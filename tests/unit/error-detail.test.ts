import { describe, expect, test } from "bun:test";
import { describeCommandError } from "../../src/commands/error-detail.js";
import { FsRollbackError } from "../../src/lib/fs.js";

describe("describeCommandError", () => {
  test("preserves rollback failure paths and recovery details", () => {
    const error = new FsRollbackError("Filesystem rollback was incomplete", {
      success: false,
      restored: [],
      removed: [],
      failures: [
        {
          path: "ghostinit.config.json",
          action: "restore",
          reason: "content-changed",
          message: "bytes changed after commit",
          recoveryPath: ".ghostinit-rollback-0123/abc",
        },
      ],
    });

    const message = describeCommandError(error);
    expect(message).toContain("Filesystem rollback was incomplete");
    expect(message).toContain("ghostinit.config.json");
    expect(message).toContain("content-changed");
    expect(message).toContain(".ghostinit-rollback-0123/abc");
  });

  test("keeps nested aggregate details", () => {
    const nested = new FsRollbackError("Filesystem rollback was incomplete", {
      success: false,
      restored: [],
      removed: [],
      failures: [
        {
          path: "package.json",
          action: "remove",
          reason: "io-error",
          message: "busy",
        },
      ],
    });
    const aggregate = new AggregateError([new Error("install failed"), nested], "Operation failed");

    const message = describeCommandError(aggregate);
    expect(message).toContain("install failed");
    expect(message).toContain("package.json");
    expect(message).toContain("io-error");
  });
});
