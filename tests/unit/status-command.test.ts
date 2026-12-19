import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { statusCommand } from "../../src/commands/status";
import { Logger } from "../../src/lib/logger";
import type { GlobalOptions } from "../../src/commands/types";

function makeOptions(cwd: string, overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return {
    cwd,
    json: true,
    yes: false,
    dryRun: false,
    force: false,
    noInstall: true,
    runtime: "bun",
    logger: new Logger({ quiet: true }),
    ...overrides,
  };
}

describe("status command lock reporting", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "ghostinit-status-"));
    mkdirSync(join(root, ".ghostinit"), { recursive: true });
    const generatedAt = "2026-01-01T00:00:00.000Z";
    writeFileSync(
      join(root, ".ghostinit", "state.json"),
      JSON.stringify({
        version: 1,
        project: {
          name: "status-test",
          runtime: "bun",
          version: "0.1.0",
          generatedAt,
        },
        checksums: {},
        generatedBy: "ghostinit",
        generatedAt,
        modules: [],
        procedures: [],
      }),
    );
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  async function statusJson(): Promise<{ data: Record<string, unknown> }> {
    let stdout = "";
    const originalWrite = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string) => {
      stdout += chunk;
      return true;
    }) as typeof process.stdout.write;
    try {
      expect(await statusCommand([], makeOptions(root))).toBe(0);
    } finally {
      process.stdout.write = originalWrite;
    }
    return JSON.parse(stdout) as { data: Record<string, unknown> };
  }

  function writeLock(ageSeconds: number): void {
    const path = join(root, ".ghostinit.lock");
    writeFileSync(
      path,
      JSON.stringify({
        pid: 1234,
        startTime: "2026-01-01T00:00:00.000Z",
        host: "fixture-host",
        token: "00000000-0000-4000-8000-000000000000",
      }),
    );
    const when = new Date(Date.now() - ageSeconds * 1000);
    utimesSync(path, when, when);
  }

  it("reports a fresh lease as active", async () => {
    writeLock(1);
    const payload = await statusJson();
    expect(payload.data.lockActive).toBe(true);
    expect(payload.data.lockState).toBe("active");
    expect(payload.data.lockOwner).toMatchObject({ pid: 1234, host: "fixture-host" });
  });

  it("reports an expired lease as takeover-eligible instead of active", async () => {
    writeLock(10 * 60);
    const payload = await statusJson();
    expect(payload.data.lockActive).toBe(false);
    expect(payload.data.lockState).toBe("stale");
    expect(payload.data.lockAgeMs as number).toBeGreaterThan(5 * 60 * 1000);
  });

  it("reports no lock when the owner file is absent", async () => {
    const payload = await statusJson();
    expect(payload.data.lockActive).toBe(false);
    expect(payload.data.lockState).toBe("absent");
  });
});
