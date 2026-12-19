import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCommand } from "../../src/commands/create";
import { initCommand } from "../../src/commands/init";
import { ConflictError } from "../../src/lib/errors";
import { Logger } from "../../src/lib/logger";
import type { GlobalOptions } from "../../src/commands/types";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function options(cwd: string, overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return {
    cwd,
    json: false,
    yes: true,
    dryRun: true,
    force: false,
    noInstall: true,
    runtime: "bun",
    logger: new Logger({ quiet: true }),
    ...overrides,
  };
}

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "ghostinit-dry-run-guard-"));
  roots.push(root);
  return root;
}

describe("dry-run destination guards", () => {
  test("create --dry-run predicts the existing-target conflict", async () => {
    const root = tempRoot();
    mkdirSync(join(root, "demo"));
    await expect(createCommand(["demo"], options(root))).rejects.toBeInstanceOf(ConflictError);
  });

  test("create --dry-run still previews an absent target", async () => {
    const root = tempRoot();
    expect(await createCommand(["demo"], options(root))).toBe(0);
  });

  test("init --dry-run predicts the non-empty directory conflict", async () => {
    const root = tempRoot();
    writeFileSync(join(root, "existing.txt"), "existing\n");
    await expect(initCommand([], options(root))).rejects.toBeInstanceOf(ConflictError);
  });

  test("init --dry-run still previews an empty directory", async () => {
    const root = tempRoot();
    expect(await initCommand([], options(root))).toBe(0);
  });
});
