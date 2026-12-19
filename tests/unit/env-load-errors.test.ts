import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnvMap } from "../../src/commands/doctor/env.js";
import { GhostinitError } from "../../src/lib/errors.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    try {
      chmodSync(join(root, ".env.local"), 0o600);
    } catch {
      // The file may not exist in every test.
    }
    rmSync(root, { recursive: true, force: true });
  }
});

describe("loadEnvMap unreadable files", () => {
  test("reports a file that exists but cannot be read instead of ignoring it", async () => {
    // Windows ACLs make a chmod-based unreadable file nondeterministic.
    if (process.platform === "win32") return;
    const root = mkdtempSync(join(tmpdir(), "ghostinit-env-unreadable-"));
    roots.push(root);
    writeFileSync(join(root, ".env.local"), "APP_NAME=hidden\n");
    chmodSync(join(root, ".env.local"), 0o000);

    const errors: string[] = [];
    const vars = await loadEnvMap(root, { onError: ({ file }) => errors.push(file) });
    expect(vars).toEqual({});
    expect(errors).toEqual([".env.local"]);
    await expect(loadEnvMap(root)).rejects.toBeInstanceOf(GhostinitError);
  });
});
