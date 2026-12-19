/**
 * turbo.json environment repair (`check --fix` / `doctor --fix`).
 *
 * The repair must derive its expected list from the resolved project config,
 * leave a correct audience/capability-filtered file untouched, record the new
 * managed-file hash in the same transaction, and never touch an unrelated
 * Turbo repository.
 */
import { afterEach, describe, expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixTurboEnv } from "../../src/commands/check.js";
import { FsRollbackError, FsTransaction } from "../../src/lib/fs.js";
import { projectConfigSchema } from "../../src/lib/config.js";
import { Logger } from "../../src/lib/logger.js";
import { hashContent } from "../../src/lib/checksum.js";
import { getCapabilityScopedGlobalEnvKeys } from "../../src/generation/capability-environment-sanitizer.js";
import { ENV_PLACEHOLDERS, getGlobalEnvKeys } from "../../src/lib/env-manifest.js";
import {
  projectConfigToDesired,
  resolveDesiredProjectConfig,
} from "../../src/lib/project-config.js";
import { createManagedFileState, loadState, saveState } from "../../src/lib/state.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import { envExampleContent } from "../../src/templates/shared/env.js";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import { buildProjectGenerationPlan } from "../../src/templates/default.js";

const roots: string[] = [];
const logger = new Logger({ quiet: true });

const config = projectConfigSchema.parse({
  name: "turbo-env-repair",
  runtime: "bun",
  version: "0.1.0",
  mode: "monorepo",
  framework: "nextjs",
  database: "postgres",
  billing: ["stripe"],
  features: [],
  apps: ["web"],
  preset: "custom",
  cache: "none",
  deploy: "none",
  auth: true,
  api: true,
  email: false,
  analytics: false,
  agent: false,
  i18n: false,
  pdf: false,
  messaging: false,
  storage: false,
  notifications: false,
  featureFlags: "none",
  jobs: false,
});

function temporaryRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "ghostinit-turbo-env-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
});

async function project(globalEnv?: (expected: string[]) => string[]): Promise<{
  root: string;
  expected: string[];
}> {
  const root = temporaryRoot();
  const desired = projectConfigToDesired(config);
  const resolved = resolveDesiredProjectConfig(desired);
  const expected = getCapabilityScopedGlobalEnvKeys(resolved);
  const files = generateProjectFiles(config, { dryRun: true }).map((file) => {
    if (file.path !== "turbo.json") return file;
    const parsed = JSON.parse(file.content) as { globalEnv?: string[] };
    parsed.globalEnv = globalEnv ? globalEnv(expected) : expected;
    return { path: file.path, content: `${JSON.stringify(parsed, null, 2)}\n` };
  });
  for (const file of files) {
    mkdirSync(join(root, file.path, ".."), { recursive: true });
    writeFileSync(join(root, file.path), file.content);
  }
  await saveState(root, config, [], [], [], {
    desiredConfig: desired,
    managedFiles: files.map((file) => createManagedFileState(file.path, file.content)),
    acceptConfigChanges: true,
  });
  return { root, expected };
}

function turboGlobalEnv(root: string): string[] {
  return (JSON.parse(readFileSync(join(root, "turbo.json"), "utf8")) as { globalEnv: string[] })
    .globalEnv;
}

/**
 * Minimal V2 project whose only managed file is turbo.json. Keeps repair tests
 * independent of template generation while exercising the same persisted state.
 */
async function turboProject(turbo: Record<string, unknown>): Promise<string> {
  const root = temporaryRoot();
  const desired = projectConfigToDesired(config);
  const content = `${JSON.stringify(turbo, null, 2)}\n`;
  writeFileSync(join(root, "turbo.json"), content);
  await saveState(root, config, [], [], [], {
    desiredConfig: desired,
    managedFiles: [createManagedFileState("turbo.json", content)],
    acceptConfigChanges: true,
  });
  return root;
}

describe("fixTurboEnv", () => {
  test("repairs a wrong globalEnv and stages the managed-file hash", async () => {
    const { root, expected } = await project(() => ["NODE_ENV"]);
    const state = await loadState(root);
    const result = await fixTurboEnv(root, logger, { state });

    expect(result.fixed).toBe(true);
    expect(result.failed).toBe(false);
    expect(turboGlobalEnv(root)).toEqual(expected);

    const repaired = readFileSync(join(root, "turbo.json"), "utf8");
    const reloaded = await loadState(root);
    expect(reloaded?.files["turbo.json"]?.contentHash).toBe(hashContent(repaired));
    expect(reloaded?.files["turbo.json"]?.size).toBe(Buffer.byteLength(repaired, "utf8"));
  });

  test("leaves a correct capability-filtered file and its state untouched", async () => {
    const { root } = await project();
    const state = await loadState(root);
    const turboBefore = readFileSync(join(root, "turbo.json"), "utf8");
    const stateBefore = readFileSync(join(root, ".ghostinit", "state.json"), "utf8");

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.fixed).toBe(false);
    expect(result.wouldFix).toBe(false);
    expect(result.message).toContain("already in sync");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(turboBefore);
    expect(readFileSync(join(root, ".ghostinit", "state.json"), "utf8")).toBe(stateBefore);
  });

  test("treats a reordered but complete globalEnv as in sync", async () => {
    const { root } = await project((expected) => [...expected].reverse());
    const state = await loadState(root);
    const turboBefore = readFileSync(join(root, "turbo.json"), "utf8");

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.fixed).toBe(false);
    expect(result.message).toContain("already in sync");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(turboBefore);
  });

  test("does not touch an unrelated Turbo repository without GhostInit state", async () => {
    const root = temporaryRoot();
    const turbo = `${JSON.stringify({ globalEnv: ["CUSTOM_ONLY"] }, null, 2)}\n`;
    writeFileSync(join(root, "turbo.json"), turbo);

    const result = await fixTurboEnv(root, logger);

    expect(result.skipped).toBe(true);
    expect(result.fixed).toBe(false);
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(turbo);
  });

  test("reports malformed turbo.json as a failed repair", async () => {
    const { root } = await project();
    const state = await loadState(root);
    writeFileSync(join(root, "turbo.json"), "{ not json");

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.failed).toBe(true);
    expect(result.fixed).toBe(false);
    expect(result.message).toContain("Failed to fix turbo.json");
  });

  test("refuses to migrate V1 state and directs the user to upgrade", async () => {
    const root = temporaryRoot();
    mkdirSync(join(root, ".ghostinit"), { recursive: true });
    copyFileSync(
      join(import.meta.dir, "..", "fixtures", "compatibility", "v1-state.json"),
      join(root, ".ghostinit", "state.json"),
    );
    const turbo = `${JSON.stringify({ globalEnv: ["CUSTOM_ONLY"] }, null, 2)}\n`;
    writeFileSync(join(root, "turbo.json"), turbo);
    const stateBefore = readFileSync(join(root, ".ghostinit", "state.json"), "utf8");

    const result = await fixTurboEnv(root, logger);

    expect(result.fixed).toBe(false);
    expect(result.refused).toBe(true);
    expect(result.message).toContain("ghostinit upgrade");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(turbo);
    // No half-migration: a V2 state without ghostinit.config.json is unloadable.
    expect(readFileSync(join(root, ".ghostinit", "state.json"), "utf8")).toBe(stateBefore);
    expect(existsSync(join(root, "ghostinit.config.json"))).toBe(false);
    expect((await loadState(root))?.sourceVersion).toBe(1);
  });

  test("refuses to bless unrelated local edits to turbo.json", async () => {
    const root = await turboProject({ globalEnv: ["NODE_ENV"] });
    const state = await loadState(root);
    const edited = JSON.parse(readFileSync(join(root, "turbo.json"), "utf8")) as Record<
      string,
      unknown
    >;
    edited.$schema = "https://turbo.build/schema.json";
    edited.tasks = { "operator-task": { cache: false } };
    const editedContent = `${JSON.stringify(edited, null, 2)}\n`;
    writeFileSync(join(root, "turbo.json"), editedContent);
    const stateBefore = readFileSync(join(root, ".ghostinit", "state.json"), "utf8");

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.fixed).toBe(false);
    expect(result.refused).toBe(true);
    expect(result.message).toContain("modified");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(editedContent);
    expect(readFileSync(join(root, ".ghostinit", "state.json"), "utf8")).toBe(stateBefore);
  });

  test("rejects a non-object turbo.json instead of claiming a fix", async () => {
    const root = await turboProject({ globalEnv: ["NODE_ENV"] });
    const state = await loadState(root);
    const arrayContent = `${JSON.stringify(["not-an-object"], null, 2)}\n`;
    writeFileSync(join(root, "turbo.json"), arrayContent);

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.failed).toBe(true);
    expect(result.fixed).toBe(false);
    expect(result.message).toContain("JSON object");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(arrayContent);
  });

  test("refuses to adopt an untracked turbo.json", async () => {
    const root = temporaryRoot();
    const desired = projectConfigToDesired(config);
    const content = `${JSON.stringify({ globalEnv: ["NODE_ENV"] }, null, 2)}\n`;
    writeFileSync(join(root, "turbo.json"), content);
    await saveState(root, config, [], [], [], {
      desiredConfig: desired,
      managedFiles: [],
      acceptConfigChanges: true,
    });
    const state = await loadState(root);

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.fixed).toBe(false);
    expect(result.refused).toBe(true);
    expect(result.message).toContain("not tracked");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(content);
    expect((await loadState(root))?.files["turbo.json"]).toBeUndefined();
  });

  test("surfaces FsRollbackError recovery details from the repair transaction", async () => {
    const { root } = await project(() => ["NODE_ENV"]);
    const state = await loadState(root);
    const original = FsTransaction.prototype.commit;
    FsTransaction.prototype.commit = async () => {
      throw new FsRollbackError("Filesystem rollback was incomplete", {
        success: false,
        restored: [],
        removed: [],
        failures: [
          {
            path: "turbo.json",
            action: "restore",
            reason: "content-changed",
            message: "bytes changed after commit",
            recoveryPath: ".ghostinit-rollback-0123/replacement",
          },
        ],
      });
    };
    try {
      const result = await fixTurboEnv(root, logger, { state });
      expect(result.failed).toBe(true);
      expect(result.message).toContain("turbo.json");
      expect(result.message).toContain("recovery path: .ghostinit-rollback-0123/replacement");
    } finally {
      FsTransaction.prototype.commit = original;
    }
  });

  test("rejects a non-array globalEnv instead of discarding it", async () => {
    const root = await turboProject({ globalEnv: "NODE_ENV" });
    const state = await loadState(root);
    const content = readFileSync(join(root, "turbo.json"), "utf8");

    const result = await fixTurboEnv(root, logger, { state });

    expect(result.failed).toBe(true);
    expect(result.message).toContain("globalEnv");
    expect(readFileSync(join(root, "turbo.json"), "utf8")).toBe(content);
  });
});

describe("env manifest capability filtering", () => {
  test("filters capability-owned keys while keeping core keys", () => {
    const keys = getGlobalEnvKeys("bun", {
      framework: "nextjs",
      hasWeb: true,
      database: "none",
      capabilities: {
        auth: false,
        billing: false,
        email: false,
        analytics: false,
        featureFlags: false,
        cache: false,
        storage: false,
        messaging: false,
        notifications: false,
        jobs: false,
        agent: false,
        transport: false,
      },
    });
    for (const key of [
      "BETTER_AUTH_SECRET",
      "STRIPE_SECRET_KEY",
      "POSTGRES_PASSWORD",
      "CONVEX_URL",
      "POSTHOG_HOST",
      "UPSTASH_REDIS_REST_URL",
      "S3_BUCKET",
      "NOTIFICATION_TOKEN_ENCRYPTION_KEY",
      "JOB_WORKER_ID",
      "AI_GATEWAY_API_KEY",
    ]) {
      expect(keys, key).not.toContain(key);
    }
    expect(keys).toContain("NODE_ENV");
    expect(keys).toContain("RUNTIME");
    expect(keys).toContain("NEXT_PUBLIC_*");
  });

  test("placeholder keys match the env var names they represent", () => {
    expect(ENV_PLACEHOLDERS).toHaveProperty("STRIPE_PUBLISHABLE_KEY");
    expect(ENV_PLACEHOLDERS).toHaveProperty("CHARGILY_SECRET_KEY");
    expect(ENV_PLACEHOLDERS).toHaveProperty("CHARGILY_WEBHOOK_SECRET");
    expect(ENV_PLACEHOLDERS).not.toHaveProperty("STRIPE_PUBLISHABLE");
    expect(ENV_PLACEHOLDERS).not.toHaveProperty("CHARGILY_SECRET");
  });
});

describe("capability-aware env files", () => {
  const offAudience = {
    framework: "nextjs",
    hasWeb: true,
    hasHarness: false,
    capabilities: {
      auth: false,
      billing: false,
      email: false,
      analytics: false,
      featureFlags: false,
      cache: false,
      storage: false,
      messaging: false,
      notifications: false,
      jobs: false,
      agent: false,
      transport: false,
    },
  } as const;

  test("unselected capability guidance is not emitted", () => {
    const content = envExampleContent("demo", [], false, "bun", "monorepo", "none", offAudience);
    for (const marker of [
      "TRUSTED_PROXY",
      "GOOGLE_CLIENT_ID",
      "OAuth",
      "UPSTASH",
      "S3_",
      "NOTIFICATION_TOKEN",
      "JOB_",
      "POSTHOG",
      "Billing:",
    ]) {
      expect(content, marker).not.toContain(marker);
    }
    expect(content).toContain("MAINTENANCE_MODE=false");
    expect(content).toContain("RUNTIME=bun");
  });

  test("monorepo runtime comment follows the selected runtime", () => {
    const content = envExampleContent("demo", [], false, "node", "monorepo", "none", offAudience);
    expect(content).toContain("# Runtime node");
    expect(content).not.toContain("# Runtime bun only");
    expect(content).toContain("RUNTIME=node");
  });
});

describe("per-app local env audiences", () => {
  test("web and mobile .env.local files only carry their own public prefix", () => {
    const resolution = resolveCreateConfig({
      name: "per-app-env",
      runtime: "bun",
      mode: "monorepo",
      framework: "nextjs",
      billing: [],
      features: [],
      database: "postgres",
      databaseWasExplicit: true,
      apps: ["web", "mobile"],
      preset: "custom",
      cache: "none",
      deploy: "none",
      withAuth: true,
      withApi: true,
      withEmail: false,
      withAnalytics: false,
      withAgent: false,
      withI18n: false,
      withPdf: false,
      withMessaging: false,
      withStorage: false,
      withNotifications: false,
      featureFlags: "none",
      withJobs: false,
    });
    if (!resolution.ok) throw new Error(resolution.message);
    const plan = buildProjectGenerationPlan(resolution.resolvedConfig, {
      desiredConfig: resolution.desiredConfig,
    });
    const content = (path: string) =>
      plan.files.find(({ physicalPath }) => physicalPath === path)?.content ?? "";

    const root = content(".env.local");
    const web = content("apps/web/.env.local");
    const mobile = content("apps/mobile/.env.local");
    expect(root).toContain("NEXT_PUBLIC_APP_URL=");
    expect(root).toContain("EXPO_PUBLIC_APP_URL=");
    expect(web).toContain("NEXT_PUBLIC_APP_URL=");
    expect(web).not.toContain("EXPO_PUBLIC_");
    expect(mobile).toContain("EXPO_PUBLIC_APP_URL=");
    expect(mobile).not.toContain("NEXT_PUBLIC_");
  });
});
