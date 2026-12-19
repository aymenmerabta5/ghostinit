import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import type { SelfIssuedSecretOperation } from "../../src/domain/generation/types.js";
import { FileSecretMaterializer } from "../../src/generation/secret-materializer.js";
import { parseDotenvAssignments } from "../../src/lib/dotenv.js";
import {
  projectConfigToDesired,
  resolveDesiredProjectConfig,
} from "../../src/lib/project-config.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

describe("secret materialization", () => {
  test("preserves real values and reuses them across destinations", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-materialize-"));
    roots.push(root);
    writeFileSync(
      join(root, ".env.local"),
      "A=real-a\nB=REPLACE_WITH_B\nC=\nD=real-d\nE=REPLACE_WITH_E\n",
    );
    let entropyCalls = 0;
    const materializer = new FileSecretMaterializer(root, () => `minted-${++entropyCalls}`);
    const destination = (field: string) => ({
      physicalPath: ".env.local",
      format: "dotenv" as const,
      field,
    });
    const operation = (
      reference: string,
      environmentKey: string,
      fields: string[],
    ): SelfIssuedSecretOperation => ({
      kind: "generate-self-issued",
      reference,
      environmentKey,
      bytes: 8,
      encoding: "hex",
      destinations: fields.map(destination),
    });

    const receipt = await materializer.materialize([
      operation("a", "A", ["A"]),
      operation("b", "B", ["B", "C"]),
      operation("d", "D", ["D", "E"]),
    ]);

    const fields = parseDotenvAssignments(readFileSync(join(root, ".env.local"), "utf8"));
    expect(fields.get("A")).toBe("real-a");
    expect(fields.get("B")).toBe("minted-1");
    expect(fields.get("C")).toBe("minted-1");
    expect(fields.get("D")).toBe("real-d");
    expect(fields.get("E")).toBe("real-d");
    expect(entropyCalls).toBe(1);
    expect(receipt.references).toEqual(["a", "b", "d"]);
  });

  test("preserves dollar replacement tokens in propagated and minted values", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-materialize-"));
    roots.push(root);
    const operatorValue = "pa$$word$&$`$'";
    const mintedValue = "mint$&$$ed";
    writeFileSync(join(root, ".env.local"), `A=${operatorValue}\nB=REPLACE_WITH_B\n`);
    const materializer = new FileSecretMaterializer(root, () => mintedValue);
    const destination = (field: string) => ({
      physicalPath: ".env.local",
      format: "dotenv" as const,
      field,
    });
    const operation = (
      reference: string,
      environmentKey: string,
      fields: string[],
    ): SelfIssuedSecretOperation => ({
      kind: "generate-self-issued",
      reference,
      environmentKey,
      bytes: 8,
      encoding: "hex",
      destinations: fields.map(destination),
    });

    await materializer.materialize([operation("a", "A", ["A"]), operation("b", "B", ["B"])]);

    const fields = parseDotenvAssignments(readFileSync(join(root, ".env.local"), "utf8"));
    expect(fields.get("A")).toBe(operatorValue);
    expect(fields.get("B")).toBe(mintedValue);
  });

  test("rewrites the effective duplicate assignment, never an operator's earlier value", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-materialize-"));
    roots.push(root);
    // The runtime parser reads the last A (a placeholder); a first-match
    // replace would overwrite the operator's real-a instead and leave the
    // placeholder effective.
    writeFileSync(join(root, ".env.local"), "A=real-a\nB=keep-b\nA=REPLACE_WITH_A\n");
    const materializer = new FileSecretMaterializer(root, () => "minted-a");

    await materializer.materialize([
      {
        kind: "generate-self-issued",
        reference: "a",
        environmentKey: "A",
        bytes: 8,
        encoding: "hex",
        destinations: [{ physicalPath: ".env.local", format: "dotenv", field: "A" }],
      },
    ]);

    const raw = readFileSync(join(root, ".env.local"), "utf8");
    expect(raw).toContain("A=real-a\n");
    expect(raw).toContain("B=keep-b\n");
    const fields = parseDotenvAssignments(raw);
    expect(fields.get("A")).toBe("minted-a");
  });

  test("leaves a duplicated key alone when the effective value is real", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-materialize-"));
    roots.push(root);
    const content = "A=REPLACE_WITH_A\nA=real-a\n";
    writeFileSync(join(root, ".env.local"), content);
    const materializer = new FileSecretMaterializer(root, () => "minted-a");

    await materializer.materialize([
      {
        kind: "generate-self-issued",
        reference: "a",
        environmentKey: "A",
        bytes: 8,
        encoding: "hex",
        destinations: [{ physicalPath: ".env.local", format: "dotenv", field: "A" }],
      },
    ]);

    expect(readFileSync(join(root, ".env.local"), "utf8")).toBe(content);
  });

  test("billing selection resolves auth and transport instead of being rejected", () => {
    const result = resolveCreateConfig({
      name: "billing-closure",
      runtime: "bun",
      mode: "monorepo",
      framework: "nextjs",
      billing: ["stripe"],
      features: [],
      database: "postgres",
      databaseWasExplicit: true,
      apps: ["web"],
      preset: "custom",
      cache: "none",
      deploy: "none",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.config.auth).toBe(true);
    expect(result.config.api).toBe(true);
    expect(result.resolvedConfig.capabilities.auth).toBe(true);
    expect(result.resolvedConfig.capabilities.transport).toBe(true);
  });

  test("legacy duplicate billing providers are deduped before desired-state validation", () => {
    const desired = projectConfigToDesired({
      name: "legacy-duplicate-billing",
      runtime: "bun",
      version: "0.1.0",
      mode: "monorepo",
      preset: "custom",
      cache: "none",
      deploy: "none",
      auth: true,
      api: true,
      email: false,
      analytics: false,
      billing: ["stripe", "stripe"],
      features: [],
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
    });

    expect(desired.capabilities.billing).toEqual({ providers: ["stripe"] });
    expect(resolveDesiredProjectConfig(desired).capabilities.billing.providers).toEqual(["stripe"]);
  });
});
