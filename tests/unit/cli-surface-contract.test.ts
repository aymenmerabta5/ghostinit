import { describe, expect, test } from "bun:test";
import { COMMAND_REGISTRY } from "../../src/cli/registry.js";
import { COMMAND_NAMES } from "../../src/cli/spec.js";
import { commandFromArgv, main } from "../../src/cli/main.js";
import { findClosestCommand, validateCommandInvocation } from "../../src/cli/validation.js";
import { ExitCode } from "../../src/lib/errors.js";

async function captureStdout(fn: () => Promise<unknown>): Promise<string> {
  const writes: string[] = [];
  const original = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    writes.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  try {
    await fn();
    return writes.join("");
  } finally {
    process.stdout.write = original;
  }
}

describe("CLI command registry", () => {
  test("every executable command has a registered handler", () => {
    const executable = COMMAND_NAMES.filter((name) => name !== "version" && name !== "help");
    expect([...COMMAND_REGISTRY.keys()].toSorted()).toEqual(executable.toSorted());
    for (const entry of COMMAND_REGISTRY.values()) {
      expect(typeof entry.handler).toBe("function");
    }
  });

  test("a command missing from the registry fails instead of printing help successfully", async () => {
    const entry = COMMAND_REGISTRY.get("status");
    COMMAND_REGISTRY.delete("status");
    try {
      const output = await captureStdout(() => main(["bun", "ghostinit", "status", "--json"]));
      const payload = JSON.parse(output) as {
        success: boolean;
        exitCode: number;
        meta: { command: string };
      };
      expect(payload.success).toBe(false);
      expect(payload.exitCode).toBe(ExitCode.GENERAL_ERROR);
      expect(payload.meta.command).toBe("status");
    } finally {
      if (entry) COMMAND_REGISTRY.set("status", entry);
    }
  });
});

describe("CLI option applicability", () => {
  test("--force is accepted by check and doctor because their --fix path reads it", () => {
    expect(() => validateCommandInvocation("check", { force: true }, ["check"])).not.toThrow();
    expect(() => validateCommandInvocation("doctor", { force: true }, ["doctor"])).not.toThrow();
  });

  test("rejection names the real commands that accept the option", () => {
    const readMessage = (run: () => void): string => {
      try {
        run();
      } catch (error) {
        return (error as Error).message;
      }
      throw new Error("expected validation to fail");
    };

    const dryRun = readMessage(() =>
      validateCommandInvocation("capabilities", { "dry-run": true }, ["capabilities"]),
    );
    expect(dryRun).toContain("--dry-run");
    expect(dryRun).toContain("create");
    expect(dryRun).toContain("check");
    expect(dryRun).not.toContain("can only be used with 'create' or 'init'");

    const force = readMessage(() =>
      validateCommandInvocation("status", { force: true }, ["status"]),
    );
    expect(force).toContain("--force");
    expect(force).toContain("check");
    expect(force).toContain("doctor");

    const cwd = readMessage(() =>
      validateCommandInvocation("help", { cwd: ".", json: true }, ["help"]),
    );
    expect(cwd).toContain("--cwd");
    expect(cwd).toContain("status");
  });

  test("--verbose stays limited to status, which reads it", () => {
    expect(() => validateCommandInvocation("status", { verbose: true }, ["status"])).not.toThrow();
    expect(() => validateCommandInvocation("check", { verbose: true }, ["check"])).toThrow(
      /--verbose/,
    );
    expect(() => validateCommandInvocation("doctor", { verbose: true }, ["doctor"])).toThrow(
      /--verbose/,
    );
  });

  test("--kind is only meaningful for add use-case", () => {
    expect(() =>
      validateCommandInvocation("add", { kind: "query" }, ["add", "use-case", "billing", "refund"]),
    ).not.toThrow();
    for (const form of ["module", "procedure", "action"]) {
      expect(() =>
        validateCommandInvocation("add", { kind: "query" }, ["add", form, "billing", "refund"]),
      ).toThrow(/--kind can only be used with: add use-case/);
    }
  });
});

describe("CLI command labels", () => {
  test("an empty positional never produces an empty meta.command", async () => {
    const output = await captureStdout(() => main(["bun", "ghostinit", "", "--json"]));
    const payload = JSON.parse(output) as {
      success: boolean;
      meta: { command: string };
    };
    expect(payload.success).toBe(false);
    expect(payload.meta.command.length).toBeGreaterThan(0);
    expect(payload.meta.command).toBe("unknown");
    expect(commandFromArgv(["bun", "ghostinit", ""])).toBe("unknown");
  });

  test("version --help explains the command instead of printing the version", async () => {
    const output = await captureStdout(() => main(["bun", "ghostinit", "version", "--help"]));
    expect(output).toContain("Usage: ghostinit <command> [options]");
    expect(output).toContain("Commands:");
  });

  test("version accepts output and logging options", async () => {
    const output = await captureStdout(() =>
      main(["bun", "ghostinit", "--version", "--quiet", "--json"]),
    );
    const payload = JSON.parse(output) as {
      success: boolean;
      meta: { command: string };
      data: { version: string };
    };
    expect(payload.success).toBe(true);
    expect(payload.meta.command).toBe("version");
    expect(payload.data.version.length).toBeGreaterThan(0);
  });
});

describe("did-you-mean suggestions", () => {
  test("recognizes adjacent transpositions on short commands", () => {
    expect(findClosestCommand("hepl")).toBe("help");
    expect(findClosestCommand("sycn")).toBe("sync");
    expect(findClosestCommand("statsu")).toBe("status");
  });

  test("keeps ordinary typo and distance behavior", () => {
    expect(findClosestCommand("creat")).toBe("create");
    expect(findClosestCommand("zzzzzzzz")).toBeUndefined();
    expect(findClosestCommand("")).toBeUndefined();
  });
});
