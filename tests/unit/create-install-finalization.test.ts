import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  mergeSeedOnceEnvironment,
  runProjectInstall,
} from "../../src/commands/create/installer.js";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import type { GlobalOptions } from "../../src/commands/types.js";
import { parseDotenvAssignments } from "../../src/lib/dotenv.js";
import { ConflictError, ExitCode, GenerationError } from "../../src/lib/errors.js";
import { FsTransaction } from "../../src/lib/fs.js";
import { loadState, stageState } from "../../src/lib/state.js";
import { buildReconcilePlan } from "../../src/lib/reconcile.js";
import { buildProjectGenerationPlan } from "../../src/templates/default.js";
import { canonicalizeGenerationPlan } from "../../src/generation/plan-formatter.js";
import { Logger } from "../../src/lib/logger.js";
import { ghostinitVersion } from "../../packages/versions";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

function fixture(mode: "monorepo" | "single" = "monorepo", variant: { email?: boolean } = {}) {
  const result = resolveCreateConfig({
    name: "finalization-safety",
    runtime: "bun",
    mode,
    framework: "nextjs",
    billing: [],
    features: [],
    database: "postgres",
    databaseWasExplicit: true,
    apps: ["web"],
    preset: "custom",
    cache: "none",
    deploy: "none",
    withAuth: true,
    withApi: true,
    withEmail: variant.email === true,
  });
  if (!result.ok) throw new Error(result.message);
  return result;
}

function options(root: string, overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return {
    cwd: root,
    json: false,
    yes: true,
    force: true,
    dryRun: false,
    noInstall: false,
    runtime: "bun",
    check: false,
    logger: new Logger({ quiet: true }),
    ...overrides,
  };
}

function installInput(
  root: string,
  overrides: Partial<GlobalOptions> = {},
  mode: "monorepo" | "single" = "monorepo",
  variant: { email?: boolean } = {},
) {
  const resolved = fixture(mode, variant);
  return {
    projectName: resolved.config.name,
    projectRoot: root,
    desiredConfig: resolved.desiredConfig,
    resolvedConfig: resolved.resolvedConfig,
    options: options(root, overrides),
    noInstall: true as const,
  };
}

describe("seed-once environment merge", () => {
  test("a duplicated key keeps the operator's earlier value and fills the effective placeholder", () => {
    const merged = mergeSeedOnceEnvironment(
      "A=real-a\nB=keep-b\nA=REPLACE_WITH_A\n",
      "A=planned-a\nB=planned-b\n",
    );
    expect(merged).toBe("A=real-a\nB=keep-b\nA=planned-a\n");
    expect(parseDotenvAssignments(merged).get("A")).toBe("planned-a");
  });
});

describe("create install finalization", () => {
  test("a late state failure restores operator env bytes instead of leaving minted secrets", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-finalize-rollback-"));
    roots.push(root);
    const originalEnvironment = "BETTER_AUTH_SECRET=operator-owned\nOPERATOR_ONLY=keep-me\n";
    writeFileSync(join(root, ".env.local"), originalEnvironment);

    await expect(
      runProjectInstall(installInput(root, {}, "single"), {
        stageState: async (...args) => {
          await stageState(...args);
          throw new Error("injected late state failure");
        },
      }),
    ).rejects.toThrow("injected late state failure");

    // The materialized values lived in the same transaction as the plan, so
    // rollback restored the operator file instead of refusing to touch it.
    expect(readFileSync(join(root, ".env.local"), "utf8")).toBe(originalEnvironment);
    expect(existsSync(join(root, "package.json"))).toBe(false);
    expect(existsSync(join(root, ".ghostinit", "state.json"))).toBe(false);
  }, 600_000);

  test("a late failure in a new project never publishes the candidate", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-finalize-publish-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");

    await expect(
      runProjectInstall(
        { ...installInput(projectRoot), requireAbsentTarget: true },
        {
          saveState: async () => {
            throw new Error("injected late state failure");
          },
        },
      ),
    ).rejects.toThrow("injected late state failure");

    expect(existsSync(projectRoot)).toBe(false);
  }, 180_000);

  test("a forced merge preserves operator environment values and only fills placeholders", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-merge-env-"));
    roots.push(root);
    writeFileSync(
      join(root, ".env.local"),
      [
        "# operator-owned values",
        "BETTER_AUTH_SECRET=operator-owned-secret",
        "OPERATOR_ONLY=keep-me",
        "POSTGRES_PASSWORD=",
        "",
      ].join("\n"),
    );

    const result = await runProjectInstall(installInput(root));
    expect(result.installFailed).toBe(false);
    expect(result.retained).toBe(true);

    const fields = parseDotenvAssignments(readFileSync(join(root, ".env.local"), "utf8"));
    expect(fields.get("BETTER_AUTH_SECRET")).toBe("operator-owned-secret");
    expect(fields.get("OPERATOR_ONLY")).toBe("keep-me");
    // Empty/placeholder fields are filled by materialization, existing real
    // values are never re-minted.
    expect(fields.get("POSTGRES_PASSWORD")).toMatch(/^[A-Za-z0-9_-]{64}$/);
  }, 180_000);

  test("a destination change during candidate work is refused before the merge writes", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-merge-baseline-"));
    roots.push(root);
    writeFileSync(join(root, "package.json"), "{}\n");

    await expect(
      runProjectInstall(installInput(root), {
        createTransaction: (transactionRoot) => {
          const transaction = new FsTransaction(transactionRoot);
          if (transactionRoot === root) return transaction;
          const commit = transaction.commit.bind(transaction);
          transaction.commit = async () => {
            const result = await commit();
            // A non-cooperating writer changes the destination after the
            // reviewed baseline was captured.
            writeFileSync(join(root, "package.json"), '{\n  "concurrent": true\n}\n');
            return result;
          };
          return transaction;
        },
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(readFileSync(join(root, "package.json"), "utf8")).toBe('{\n  "concurrent": true\n}\n');
  }, 180_000);

  test("a new project serializes on a destination-scoped lock, not the private candidate", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-destination-lock-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");
    let lockRoot = "";
    let candidateRoot = "";
    const result = await runProjectInstall(
      { ...installInput(projectRoot), requireAbsentTarget: true },
      {
        acquireLock: async (root) => {
          lockRoot = root;
          return {
            owner: { pid: process.pid, startTime: new Date().toISOString() },
            release: async () => undefined,
          };
        },
        createTransaction: (root) => {
          candidateRoot = root;
          return new FsTransaction(root);
        },
      },
    );

    expect(result.installFailed).toBe(false);
    expect(lockRoot).toBe(join(dirname(projectRoot), ".project.ghostinit-lock"));
    expect(lockRoot).not.toBe(candidateRoot);
    expect(existsSync(projectRoot)).toBe(true);
  }, 180_000);

  test("a lock-release failure does not mask a completed create", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-release-failure-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");
    const lines: string[] = [];

    const result = await runProjectInstall(
      {
        ...installInput(projectRoot, {
          logger: new Logger({ out: (chunk) => lines.push(String(chunk)) }),
        }),
        requireAbsentTarget: true,
      },
      {
        acquireLock: async () => ({
          owner: { pid: process.pid, startTime: new Date().toISOString() },
          release: async () => {
            throw new Error("injected release failure");
          },
        }),
      },
    );

    expect(result.installFailed).toBe(false);
    expect(result.retained).toBe(true);
    expect(existsSync(projectRoot)).toBe(true);
    expect(lines.join("")).toContain("Project lock release failed");
  }, 180_000);

  test("a materialization failure reports GENERATION_ERROR", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-materialize-failure-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");
    const failure = await runProjectInstall(
      { ...installInput(projectRoot), requireAbsentTarget: true },
      {
        createSecretMaterializer: () => ({
          materialize: async () => {
            throw new Error("injected materialization failure");
          },
        }),
      },
    ).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(GenerationError);
    expect((failure as GenerationError).code).toBe(ExitCode.GENERATION_ERROR);
  }, 180_000);

  test("formatter output divergence reports GENERATION_ERROR", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-format-divergence-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");
    const failure = await runProjectInstall(
      {
        ...installInput(projectRoot, { noInstall: false }),
        noInstall: false,
        requireAbsentTarget: true,
      },
      {
        runInstall: async () => undefined,
        runFormat: async (candidateRoot) => {
          writeFileSync(join(candidateRoot, "package.json"), '{ "diverged": true }\n');
        },
        runVerification: async () => undefined,
        createSecretMaterializer: () => ({
          materialize: async (operations) => ({
            references: operations.map(({ reference }) => reference),
          }),
        }),
      },
    ).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(GenerationError);
    expect((failure as GenerationError).code).toBe(ExitCode.GENERATION_ERROR);
  }, 180_000);

  test("a retry after a committed-but-unsaved merge converges instead of reporting a user edit", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-merge-retry-"));
    roots.push(root);
    await runProjectInstall(installInput(root));

    // Simulate a crash after the destination transaction committed every
    // planned byte but before state was persisted: the tree matches the next
    // plan while state still describes the previous one.
    const next = installInput(root, {}, "monorepo", { email: true });
    const plan = await canonicalizeGenerationPlan(
      buildProjectGenerationPlan(next.resolvedConfig, { desiredConfig: next.desiredConfig }),
    );
    for (const file of plan.files) {
      const absolute = join(root, ...file.physicalPath.split("/"));
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, file.content);
    }

    const retried = await runProjectInstall(next);
    expect(retried.installFailed).toBe(false);
    expect(retried.retained).toBe(true);
    expect((await loadState(root))?.generationPlan?.planHash).toBe(plan.planHash);
  }, 600_000);

  test("accepting a changed configuration drops a pending operation from the old plan", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-pending-rebase-"));
    roots.push(root);
    await runProjectInstall(installInput(root));
    const statePath = join(root, ".ghostinit", "state.json");
    const persisted = JSON.parse(readFileSync(statePath, "utf8")) as {
      configHash: string;
      pendingOperation?: unknown;
    };
    persisted.pendingOperation = {
      id: "stale-pending",
      kind: "upgrade",
      startedAt: new Date().toISOString(),
      configHash: persisted.configHash,
      planHash: "0".repeat(64),
      changes: [],
    };
    writeFileSync(statePath, `${JSON.stringify(persisted, null, 2)}\n`);

    const result = await runProjectInstall(installInput(root, {}, "monorepo", { email: true }));
    expect(result.installFailed).toBe(false);
    const state = (await loadState(root))!;
    expect(state.pendingOperation).toBeNull();
    const plan = await buildReconcilePlan(root, state, { operation: "sync" });
    expect(plan.conflicts.some(({ reason }) => reason === "pending-operation-mismatch")).toBe(
      false,
    );
  }, 600_000);

  test("a successful publish removes its sibling gate and sweeps only stale candidates", async () => {
    const parent = mkdtempSync(join(tmpdir(), "ghostinit-candidate-gc-"));
    roots.push(parent);
    const projectRoot = join(parent, "project");
    const lockRoot = join(parent, ".project.ghostinit-lock");
    const stale = join(parent, ".project.ghostinit-candidate-stale");
    const live = join(parent, ".project.ghostinit-candidate-live");
    mkdirSync(stale);
    mkdirSync(live);
    const old = new Date(Date.now() - 48 * 60 * 60 * 1000);
    utimesSync(stale, old, old);

    const result = await runProjectInstall({
      ...installInput(projectRoot),
      requireAbsentTarget: true,
    });

    expect(result.installFailed).toBe(false);
    expect(existsSync(lockRoot)).toBe(false);
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(live)).toBe(true);
  }, 600_000);

  test("a forced dry run reports the managed-file conflict the real run would hit", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-dry-run-merge-"));
    roots.push(root);
    await runProjectInstall(installInput(root));
    const managed = join(root, "package.json");
    writeFileSync(managed, `${readFileSync(managed, "utf8")}\n// operator edit\n`);

    await expect(runProjectInstall(installInput(root, { dryRun: true }))).rejects.toBeInstanceOf(
      ConflictError,
    );
  }, 600_000);

  test("a forced merge over V1 state publishes a coherent V2 state", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-merge-v1-"));
    roots.push(root);
    mkdirSync(join(root, ".ghostinit"), { recursive: true });
    const generatedAt = "2026-01-01T00:00:00.000Z";
    writeFileSync(
      join(root, ".ghostinit", "state.json"),
      `${JSON.stringify(
        {
          version: 1,
          project: { ...fixture().config, generatedAt },
          checksums: {},
          generatedBy: ghostinitVersion,
          generatedAt,
          modules: [],
          procedures: [],
        },
        null,
        2,
      )}\n`,
    );

    const result = await runProjectInstall(installInput(root));

    expect(result.installFailed).toBe(false);
    const state = await loadState(root);
    expect(state?.sourceVersion).toBe(2);
    expect(existsSync(join(root, "ghostinit.config.json"))).toBe(true);
  }, 600_000);
});
