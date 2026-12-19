import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { doctorCommand } from "../../src/commands/doctor";
import { checkSecretStrength } from "../../src/commands/doctor/checks";
import { loadEnvMap } from "../../src/commands/doctor/env";
import { FsTransaction } from "../../src/lib/fs";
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

async function captureJson(
  run: () => Promise<number>,
): Promise<{ exitCode: number; payload: any }> {
  let stdout = "";
  const originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string) => {
    stdout += chunk;
    return true;
  }) as typeof process.stdout.write;
  try {
    const exitCode = await run();
    return { exitCode, payload: JSON.parse(stdout) };
  } finally {
    process.stdout.write = originalWrite;
  }
}

describe("doctor --fix secret minting", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "ghostinit-doctor-env-"));
    mkdirSync(join(root, ".ghostinit"), { recursive: true });
    const generatedAt = "2026-01-01T00:00:00.000Z";
    writeFileSync(
      join(root, ".ghostinit", "state.json"),
      JSON.stringify({
        version: 1,
        project: {
          name: "doctor-env",
          runtime: "bun",
          version: "0.1.0",
          generatedAt,
          mode: "single",
          preset: "custom",
          framework: "nextjs",
          database: "convex",
          apps: ["web"],
          deploy: "none",
          billing: [],
          features: [],
          auth: true,
          api: true,
          email: false,
          analytics: false,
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

  it("mints the notification token key and harness internal auth secret", async () => {
    writeFileSync(
      join(root, ".env.example"),
      [
        "BETTER_AUTH_SECRET=REPLACE_WITH_A_STRONG_SECRET_AT_LEAST_32_CHARS",
        "NOTIFICATION_TOKEN_ENCRYPTION_KEY=REPLACE_WITH_32_BYTE_BASE64URL_KEY",
        "HARNESS_INTERNAL_AUTH_SECRET=REPLACE_WITH_A_STRONG_RANDOM_SECRET_AT_LEAST_32_CHARS",
        "",
      ].join("\n"),
    );

    let stdout = "";
    const originalWrite = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string) => {
      stdout += chunk;
      return true;
    }) as typeof process.stdout.write;
    try {
      await doctorCommand([], makeOptions(root, { fix: true, force: true }));
    } finally {
      process.stdout.write = originalWrite;
    }

    const content = readFileSync(join(root, ".env.local"), "utf8");
    expect(content).not.toContain("REPLACE_WITH");
    const notification = /^NOTIFICATION_TOKEN_ENCRYPTION_KEY=(.+)$/m.exec(content)?.[1];
    const harness = /^HARNESS_INTERNAL_AUTH_SECRET=(.+)$/m.exec(content)?.[1];
    expect(notification).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(harness?.length ?? 0).toBeGreaterThanOrEqual(32);

    const payload = JSON.parse(stdout);
    expect(payload.data.fixed).toEqual(
      expect.arrayContaining(["NOTIFICATION_TOKEN_ENCRYPTION_KEY", "HARNESS_INTERNAL_AUTH_SECRET"]),
    );
  });

  it("rejects a long REPLACE_WITH placeholder as a weak secret without echoing it", async () => {
    const placeholder = "REPLACE_WITH_A_STRONG_SECRET_AT_LEAST_32_CHARS";
    const saved = process.env.BETTER_AUTH_SECRET;
    delete process.env.BETTER_AUTH_SECRET;
    try {
      writeFileSync(join(root, ".env"), `BETTER_AUTH_SECRET=${placeholder}\n`);
      const placeholderEnv = await loadEnvMap(root);
      expect(placeholderEnv.BETTER_AUTH_SECRET_LENGTH).toBe(String(placeholder.length));
      const placeholderCheck = checkSecretStrength(
        "BETTER_AUTH_SECRET",
        placeholderEnv.BETTER_AUTH_SECRET_LENGTH,
      );
      expect(placeholderCheck.ok).toBe(false);
      expect(placeholderCheck.message).toContain("placeholder");
      expect(placeholderCheck.message).not.toContain("REPLACE_WITH");

      writeFileSync(
        join(root, ".env"),
        "BETTER_AUTH_SECRET=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG\n",
      );
      const realEnv = await loadEnvMap(root);
      expect(checkSecretStrength("BETTER_AUTH_SECRET", realEnv.BETTER_AUTH_SECRET_LENGTH).ok).toBe(
        true,
      );
    } finally {
      if (saved !== undefined) process.env.BETTER_AUTH_SECRET = saved;
    }
  });

  it("records a failing check when environment repair throws", async () => {
    writeFileSync(
      join(root, ".env.example"),
      "BETTER_AUTH_SECRET=REPLACE_WITH_A_STRONG_SECRET_AT_LEAST_32_CHARS\n",
    );
    const commit = spyOn(FsTransaction.prototype, "commit").mockRejectedValueOnce(
      new Error("simulated commit failure"),
    );
    try {
      const { exitCode, payload } = await captureJson(() =>
        doctorCommand([], makeOptions(root, { fix: true, force: true })),
      );
      expect(exitCode).not.toBe(0);
      expect(payload.success).toBe(false);
      expect(payload.data.checks).toContainEqual(
        expect.objectContaining({
          name: "environment-repair",
          ok: false,
          message: expect.stringContaining("Failed to fix env secrets"),
        }),
      );
      expect(payload.error.details.failed).toContain("environment-repair");
    } finally {
      commit.mockRestore();
    }
  });
});
