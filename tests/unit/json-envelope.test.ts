import { describe, it, expect } from "bun:test";
import { envelope } from "../../src/lib/json.js";
import { ExitCode } from "../../src/lib/errors.js";
import { FsRollbackError } from "../../src/lib/fs.js";
import { COMMAND_REGISTRY } from "../../src/cli/registry.js";
import { commandFromArgv, main } from "../../src/cli/main.js";

const DSN = "postgres://admin:hunter2@db.internal:5432/app";

describe("JSON envelope redaction", () => {
  it("redacts secrets in error.message and meta.command", () => {
    const result = envelope({
      success: false,
      exitCode: ExitCode.GENERAL_ERROR,
      error: { message: `failed to connect to ${DSN}` },
      command: DSN,
      durationMs: 3,
    });
    expect(result.error?.message).not.toContain("hunter2");
    expect(result.meta?.command).not.toContain("hunter2");
    expect(result.meta?.durationMs).toBe(3);
  });

  it("redacts data, error.details and secret-shaped values under ordinary keys", () => {
    const result = envelope({
      success: false,
      exitCode: ExitCode.VALIDATION_ERROR,
      error: {
        message: "invalid config",
        code: "VALIDATION_ERROR",
        details: { secret: { value: "hunter2" }, note: "using sk_live_abcdef1234567890" },
      },
      command: "create",
      durationMs: 1,
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("sk_live_abcdef1234567890");
    expect(result.error?.code).toBe("VALIDATION_ERROR");
  });

  it("derives meta.command from raw argv when parsing fails", async () => {
    const writes: string[] = [];
    const originalWrite = process.stdout.write;
    process.stdout.write = ((chunk: string | Uint8Array) => {
      writes.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;
    try {
      const code = await main(["bun", "ghostinit", "create", "--bogus", "--json"]);
      expect(code).toBe(ExitCode.INVALID_ARGUMENTS);
    } finally {
      process.stdout.write = originalWrite;
    }
    const payload = JSON.parse(writes.join("")) as {
      success: boolean;
      meta: { command: string };
    };
    expect(payload.success).toBe(false);
    expect(payload.meta.command).toBe("create");
  });
});

describe("CLI error rendering", () => {
  it("surfaces FsRollbackError recovery paths in the error envelope", async () => {
    const entry = COMMAND_REGISTRY.get("status")!;
    const original = entry.handler;
    entry.handler = async () => {
      throw new FsRollbackError("Filesystem rollback was incomplete", {
        success: false,
        restored: [],
        removed: [],
        failures: [
          {
            path: "owned.txt",
            action: "restore",
            reason: "content-changed",
            message: "bytes changed",
            recoveryPath: ".ghostinit-rollback-x/replacement",
          },
        ],
      });
    };

    const writes: string[] = [];
    const originalWrite = process.stdout.write;
    process.stdout.write = ((chunk: string | Uint8Array) => {
      writes.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;
    try {
      expect(await main(["bun", "ghostinit", "status", "--json"])).toBe(ExitCode.GENERAL_ERROR);
    } finally {
      process.stdout.write = originalWrite;
      entry.handler = original;
    }

    const payload = JSON.parse(writes.join("")) as { error: { message: string } };
    expect(payload.error.message).toContain("owned.txt");
    expect(payload.error.message).toContain("recovery path: .ghostinit-rollback-x/replacement");
  });

  it("prints the fatal error even when --quiet is set", async () => {
    const writes: string[] = [];
    const originalWrite = process.stderr.write;
    process.stderr.write = ((chunk: string | Uint8Array) => {
      writes.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    try {
      expect(await main(["bun", "ghostinit", "create", "--bogus", "--quiet"])).toBe(
        ExitCode.INVALID_ARGUMENTS,
      );
    } finally {
      process.stderr.write = originalWrite;
    }
    expect(writes.join("")).toMatch(/bogus/i);
  });
});

describe("commandFromArgv", () => {
  it("finds the command after options and string option values", () => {
    expect(commandFromArgv(["bun", "ghostinit", "create", "--bogus"])).toBe("create");
    expect(commandFromArgv(["bun", "ghostinit", "--cwd", "/tmp/x", "check", "--json"])).toBe(
      "check",
    );
    expect(commandFromArgv(["bun", "ghostinit", "--cwd=/tmp/x", "doctor"])).toBe("doctor");
  });

  it("returns unknown when no command was supplied", () => {
    expect(commandFromArgv(["bun", "ghostinit", "--json"])).toBe("unknown");
  });
});
