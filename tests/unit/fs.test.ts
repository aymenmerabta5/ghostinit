import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
  symlinkSync,
  utimesSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FsRollbackError, FsTransaction } from "../../src/lib/fs";

describe("FsTransaction", () => {
  let root: string;
  let cleanupRoots: string[];

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "ghostinit-fs-"));
    cleanupRoots = [root];
  });

  afterEach(() => {
    for (const path of cleanupRoots) rmSync(path, { recursive: true, force: true });
  });

  function linkedOutside(name = "linked"): { outside: string; link: string } {
    const outside = mkdtempSync(join(tmpdir(), "ghostinit-fs-outside-"));
    cleanupRoots.push(outside);
    const link = join(root, name);
    symlinkSync(outside, link, process.platform === "win32" ? "junction" : "dir");
    return { outside, link };
  }

  it("writes files on commit", async () => {
    const tx = new FsTransaction(root);
    await tx.write("hello.txt", "world");
    const { written } = await tx.commit();
    expect(written).toContain("hello.txt");
    expect(existsSync(join(root, "hello.txt"))).toBe(true);
    expect(readFileSync(join(root, "hello.txt"), "utf-8")).toBe("world");
  });

  it("does not write files on rollback", async () => {
    const tx = new FsTransaction(root);
    await tx.write("deleteme.txt", "x");
    expect(await tx.rollback()).toEqual({
      success: true,
      restored: [],
      removed: [],
      failures: [],
    });
    expect(existsSync(join(root, "deleteme.txt"))).toBe(false);
  });

  it("tracks staged paths", async () => {
    const tx = new FsTransaction(root);
    await tx.write("a/b.txt", "nested");
    expect(tx.stagedPaths).toEqual(["a/b.txt"]);
  });

  it("deletes transactionally and restores the file on rollback", async () => {
    writeFileSync(join(root, "owned.txt"), "before\n");
    const tx = new FsTransaction(root);
    await tx.delete("owned.txt");
    expect(tx.getStagedDeletes()).toEqual(["owned.txt"]);
    await tx.commit();
    expect(existsSync(join(root, "owned.txt"))).toBe(false);
    expect(await tx.rollback()).toEqual({
      success: true,
      restored: ["owned.txt"],
      removed: [],
      failures: [],
    });
    expect(readFileSync(join(root, "owned.txt"), "utf8")).toBe("before\n");
  });

  it("restores overwritten bytes only while transaction-written bytes still match", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.commit();

    expect(await tx.rollback()).toEqual({
      success: true,
      restored: ["owned.txt"],
      removed: [],
      failures: [],
    });
    expect(readFileSync(path, "utf8")).toBe("before\n");
  });

  it("removes a transaction-created file only while its bytes still match", async () => {
    const tx = new FsTransaction(root);
    await tx.write("created.txt", "generated\n");
    await tx.commit();

    expect(await tx.rollback()).toEqual({
      success: true,
      restored: [],
      removed: ["created.txt"],
      failures: [],
    });
    expect(existsSync(join(root, "created.txt"))).toBe(false);
  });

  it("preserves a concurrent edit to a transaction-created file and surfaces failure", async () => {
    const path = join(root, "created.txt");
    const tx = new FsTransaction(root);
    await tx.write("created.txt", "generated\n");
    await tx.commit();
    writeFileSync(path, "user edit\n");

    let error: unknown;
    try {
      await tx.rollback();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(FsRollbackError);
    expect((error as FsRollbackError).result).toEqual({
      success: false,
      restored: [],
      removed: [],
      failures: [
        expect.objectContaining({
          path: "created.txt",
          action: "remove",
          reason: "content-changed",
        }),
      ],
    });
    expect(readFileSync(path, "utf8")).toBe("user edit\n");
    await expect(tx.rollback()).rejects.toBe(error);
  });

  it("preserves a concurrent edit to an overwritten file and surfaces failure", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.commit();
    writeFileSync(path, "user edit\n");

    await expect(tx.rollback()).rejects.toMatchObject({
      name: "FsRollbackError",
      result: {
        success: false,
        failures: [
          expect.objectContaining({
            path: "owned.txt",
            action: "restore",
            reason: "content-changed",
          }),
        ],
      },
    });
    expect(readFileSync(path, "utf8")).toBe("user edit\n");
  });

  it("does not overwrite a file that appears after a transactional deletion", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.delete("owned.txt");
    await tx.commit();
    writeFileSync(path, "replacement\n");

    await expect(tx.rollback()).rejects.toMatchObject({
      name: "FsRollbackError",
      result: {
        success: false,
        failures: [
          expect.objectContaining({
            path: "owned.txt",
            action: "restore",
            reason: "path-appeared",
          }),
        ],
      },
    });
    expect(readFileSync(path, "utf8")).toBe("replacement\n");
  });

  it("reports partial rollback while safely completing unaffected paths", async () => {
    const tx = new FsTransaction(root);
    await tx.write("safe.txt", "generated safe\n");
    await tx.write("edited.txt", "generated edited\n");
    await tx.commit();
    writeFileSync(join(root, "edited.txt"), "user edit\n");

    await expect(tx.rollback()).rejects.toMatchObject({
      name: "FsRollbackError",
      result: {
        success: false,
        removed: ["safe.txt"],
        failures: [expect.objectContaining({ path: "edited.txt" })],
      },
    });
    expect(existsSync(join(root, "safe.txt"))).toBe(false);
    expect(readFileSync(join(root, "edited.txt"), "utf8")).toBe("user edit\n");
  });

  it("compensates an applied commit prefix without deleting a peer staging file", async () => {
    const peerStaging = join(root, "blocked.txt.ghostinit-staging");
    writeFileSync(peerStaging, "peer transaction\n");
    const tx = new FsTransaction(root);
    await tx.write("first.txt", "first generated\n");
    await tx.write("blocked.txt", "blocked generated\n");

    await expect(tx.commit()).rejects.toMatchObject({ code: "EEXIST" });
    expect(existsSync(join(root, "first.txt"))).toBe(false);
    expect(existsSync(join(root, "blocked.txt"))).toBe(false);
    expect(readFileSync(peerStaging, "utf8")).toBe("peer transaction\n");
  });

  it("keeps canonical safety work linear across a deep batched commit and rollback", async () => {
    const tx = new FsTransaction(root);
    const fileCount = 24;
    for (let index = 0; index < fileCount; index += 1) {
      await tx.write(`deep/shared/generated/files/file-${index}.txt`, `content ${index}\n`);
    }

    await tx.commit();
    const afterCommit = tx.getSafetyDiagnostics();
    expect(afterCommit.pathValidations).toBeLessThanOrEqual(fileCount * 8 + 20);
    // Each path validation canonicalizes only its deepest existing component,
    // regardless of path depth. The extra call establishes the canonical root.
    expect(afterCommit.realpathCalls).toBeLessThanOrEqual(afterCommit.pathValidations + 1);

    await tx.rollback();
    const afterRollback = tx.getSafetyDiagnostics();
    expect(afterRollback.pathValidations - afterCommit.pathValidations).toBeLessThanOrEqual(
      fileCount * 8 + 20,
    );
    expect(afterRollback.realpathCalls - afterCommit.realpathCalls).toBeLessThanOrEqual(
      afterRollback.pathValidations - afterCommit.pathValidations,
    );
  });

  it("rejects writes through a symlink or Windows junction parent", async () => {
    const { outside } = linkedOutside();
    const tx = new FsTransaction(root);
    await expect(tx.write("linked/escaped.txt", "outside\n")).rejects.toThrow(
      /symbolic link or junction/,
    );
    expect(existsSync(join(outside, "escaped.txt"))).toBe(false);
  });

  it("rejects reads and deletes through a symlink or Windows junction parent", async () => {
    const { outside } = linkedOutside();
    writeFileSync(join(outside, "victim.txt"), "keep\n");
    const tx = new FsTransaction(root);
    await expect(tx.readText("linked/victim.txt")).rejects.toThrow(/symbolic link or junction/);
    await expect(tx.delete("linked/victim.txt")).rejects.toThrow(/symbolic link or junction/);
    expect(readFileSync(join(outside, "victim.txt"), "utf8")).toBe("keep\n");
  });

  it("never traverses linked directories while cleaning stale staging files", async () => {
    const { outside } = linkedOutside();
    const victim = join(outside, "victim.ghostinit-staging");
    writeFileSync(victim, "keep\n");
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(victim, old, old);

    const result = await new FsTransaction(root).cleanupStaleStaging();
    expect(result.removed).toEqual([]);
    expect(readFileSync(victim, "utf8")).toBe("keep\n");
  });

  it("cleans only exact regular-file staging names owned by FsTransaction", async () => {
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const owned = join(root, "owned.txt.ghostinit-staging");
    const containsSubstring = join(root, "notes.ghostinit-staging.keep");
    const startsWithMarker = join(root, ".ghostinit-staging-backup");
    const exactMarker = join(root, ".ghostinit-staging");
    const stagingLikeDirectory = join(root, "cache.ghostinit-staging");
    writeFileSync(owned, "remove\n");
    writeFileSync(containsSubstring, "keep substring\n");
    writeFileSync(startsWithMarker, "keep prefix\n");
    writeFileSync(exactMarker, "keep exact marker\n");
    mkdirSync(stagingLikeDirectory);
    writeFileSync(join(stagingLikeDirectory, "keep.txt"), "keep directory\n");
    const nestedStagingLikeFile = join(stagingLikeDirectory, "nested.txt.ghostinit-staging");
    writeFileSync(nestedStagingLikeFile, "keep nested staging-like file\n");
    for (const path of [
      owned,
      containsSubstring,
      startsWithMarker,
      exactMarker,
      stagingLikeDirectory,
      nestedStagingLikeFile,
    ]) {
      utimesSync(path, old, old);
    }

    const result = await new FsTransaction(root).cleanupStaleStaging();
    expect(result.removed).toEqual(["owned.txt.ghostinit-staging"]);
    expect(existsSync(owned)).toBe(false);
    expect(readFileSync(containsSubstring, "utf8")).toBe("keep substring\n");
    expect(readFileSync(startsWithMarker, "utf8")).toBe("keep prefix\n");
    expect(readFileSync(exactMarker, "utf8")).toBe("keep exact marker\n");
    expect(readFileSync(join(stagingLikeDirectory, "keep.txt"), "utf8")).toBe("keep directory\n");
    expect(readFileSync(nestedStagingLikeFile, "utf8")).toBe("keep nested staging-like file\n");
  });

  it("aborts when a staged write changes before commit", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    writeFileSync(path, "concurrent user edit\n");

    await expect(tx.commit()).rejects.toThrow(/changed after it was staged/);
    expect(readFileSync(path, "utf8")).toBe("concurrent user edit\n");
  });

  it("does not overwrite a file that appears after write validation", async () => {
    const path = join(root, "appeared.txt");
    const tx = new FsTransaction(root);
    await tx.write("appeared.txt", "generated\n");

    type WriteReadyHook = (...args: unknown[]) => Promise<void>;
    const internals = tx as unknown as { assertStagedWriteReady: WriteReadyHook };
    const validate = internals.assertStagedWriteReady.bind(tx);
    internals.assertStagedWriteReady = async (...args: unknown[]) => {
      await validate(...args);
      writeFileSync(path, "peer bytes\n");
    };

    await expect(tx.commit()).rejects.toMatchObject({ code: "EEXIST" });
    expect(readFileSync(path, "utf8")).toBe("peer bytes\n");
  });

  it("captures and restores an edit racing an overwrite after validation", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");

    type QuarantineHook = (...args: unknown[]) => Promise<unknown>;
    const internals = tx as unknown as { quarantineCurrentFile: QuarantineHook };
    const quarantine = internals.quarantineCurrentFile.bind(tx);
    internals.quarantineCurrentFile = async (...args: unknown[]) => {
      writeFileSync(path, "peer edit\n");
      return quarantine(...args);
    };

    await expect(tx.commit()).rejects.toThrow(/changed while the staged write was being applied/);
    expect(readFileSync(path, "utf8")).toBe("peer edit\n");
  });

  it("captures and restores an edit racing a deletion after validation", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.delete("owned.txt");

    type QuarantineHook = (...args: unknown[]) => Promise<unknown>;
    const internals = tx as unknown as { quarantineCurrentFile: QuarantineHook };
    const quarantine = internals.quarantineCurrentFile.bind(tx);
    internals.quarantineCurrentFile = async (...args: unknown[]) => {
      writeFileSync(path, "peer edit\n");
      return quarantine(...args);
    };

    await expect(tx.commit()).rejects.toThrow(
      /changed while the staged deletion was being applied/,
    );
    expect(readFileSync(path, "utf8")).toBe("peer edit\n");
  });

  it("honors staged writes and deletes in the in-memory overlay", async () => {
    writeFileSync(join(root, "gone.txt"), "old\n");
    const tx = new FsTransaction(root);
    await tx.write("new.txt", "fresh\n");
    await tx.delete("gone.txt");

    expect(await tx.exists("new.txt")).toBe(true);
    expect(await tx.readText("new.txt")).toBe("fresh\n");
    // The overlay is the transaction's view: a staged delete must hide the
    // on-disk bytes from later reads in the same transaction.
    expect(await tx.exists("gone.txt")).toBe(false);
    expect(await tx.readText("gone.txt")).toBeUndefined();

    await tx.rollback();
    expect(await tx.exists("gone.txt")).toBe(true);
    expect(await tx.readText("gone.txt")).toBe("old\n");
  });

  it("recovers the only copy from a stale rollback container left by a crash", async () => {
    const container = ".ghostinit-rollback-12345678-1234-1234-1234-123456789abc";
    mkdirSync(join(root, container));
    writeFileSync(join(root, container, "target"), "crash-victim.txt");
    writeFileSync(join(root, container, "displaced"), "original bytes\n");
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, container), old, old);

    const result = await new FsTransaction(root).cleanupStaleRollback();
    expect(result).toEqual({ recovered: [container], removed: [], unrecovered: [] });
    expect(readFileSync(join(root, "crash-victim.txt"), "utf8")).toBe("original bytes\n");
    expect(existsSync(join(root, container))).toBe(false);
  });

  it("never overwrites newer bytes and never deletes an unowned rollback container", async () => {
    const collided = ".ghostinit-rollback-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    writeFileSync(join(root, "target.txt"), "newer bytes\n");
    mkdirSync(join(root, collided));
    writeFileSync(join(root, collided, "target"), "target.txt");
    writeFileSync(join(root, collided, "displaced"), "older bytes\n");

    const unowned = ".ghostinit-rollback-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
    mkdirSync(join(root, unowned));
    writeFileSync(join(root, unowned, "displaced"), "unknown owner\n");

    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, collided), old, old);
    utimesSync(join(root, unowned), old, old);

    const result = await new FsTransaction(root).cleanupStaleRollback();
    expect(result.unrecovered.sort()).toEqual([collided, unowned].sort());
    expect(readFileSync(join(root, "target.txt"), "utf8")).toBe("newer bytes\n");
    expect(readFileSync(join(root, collided, "displaced"), "utf8")).toBe("older bytes\n");
    expect(readFileSync(join(root, unowned, "displaced"), "utf8")).toBe("unknown owner\n");
  });

  it("removes an empty stale rollback container", async () => {
    const container = ".ghostinit-rollback-dddddddd-dddd-dddd-dddd-dddddddddddd";
    mkdirSync(join(root, container));
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, container), old, old);

    const result = await new FsTransaction(root).cleanupStaleRollback();
    expect(result).toEqual({ recovered: [], removed: [container], unrecovered: [] });
    expect(existsSync(join(root, container))).toBe(false);
  });

  it("leaves a fresh rollback container for its live transaction", async () => {
    const container = ".ghostinit-rollback-cccccccc-cccc-cccc-cccc-cccccccccccc";
    mkdirSync(join(root, container));
    writeFileSync(join(root, container, "target"), "live.txt");
    writeFileSync(join(root, container, "displaced"), "live bytes\n");

    const result = await new FsTransaction(root).cleanupStaleRollback();
    expect(result).toEqual({ recovered: [], removed: [], unrecovered: [] });
    expect(readFileSync(join(root, container, "displaced"), "utf8")).toBe("live bytes\n");
    expect(existsSync(join(root, "live.txt"))).toBe(false);
  });

  it("reports stranded rollback containers read-only, including fresh ones", async () => {
    const fresh = ".ghostinit-rollback-eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
    mkdirSync(join(root, fresh));
    writeFileSync(join(root, fresh, "target"), "stranded.txt");
    writeFileSync(join(root, fresh, "displaced"), "original bytes\n");

    const unsafe = ".ghostinit-rollback-ffffffff-ffff-ffff-ffff-ffffffffffff";
    mkdirSync(join(root, unsafe));
    writeFileSync(join(root, unsafe, "target"), "../../outside.txt");
    writeFileSync(join(root, unsafe, "displaced"), "unsafe bytes\n");
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, unsafe), old, old);

    const reports = await new FsTransaction(root).inspectRollbackContainers();
    const freshReport = reports.find((report) => report.path === fresh);
    expect(freshReport).toMatchObject({
      path: fresh,
      targetPath: "stranded.txt",
      stale: false,
    });
    expect(freshReport?.entries.sort()).toEqual(["displaced", "target"]);
    const unsafeReport = reports.find((report) => report.path === unsafe);
    expect(unsafeReport?.stale).toBe(true);
    expect(unsafeReport?.targetPath).toBeUndefined();

    // Inspection never mutates the stranded originals.
    expect(readFileSync(join(root, fresh, "displaced"), "utf8")).toBe("original bytes\n");
    expect(existsSync(join(root, "stranded.txt"))).toBe(false);
  });

  it("keeps a rollback manifest while replacement bytes survive", async () => {
    writeFileSync(join(root, "owned.txt"), "before\n");
    const tx = new FsTransaction(root);
    await tx.delete("owned.txt");
    await tx.commit();

    type RemoveReplacement = (...args: unknown[]) => Promise<void>;
    const internals = tx as unknown as { removeReplacement: RemoveReplacement };
    internals.removeReplacement = async () => {
      throw new Error("simulated unlink failure");
    };

    expect(await tx.rollback()).toEqual({
      success: true,
      restored: ["owned.txt"],
      removed: [],
      failures: [],
    });
    expect(readFileSync(join(root, "owned.txt"), "utf8")).toBe("before\n");

    const container = readdirSync(root).find((name) => name.startsWith(".ghostinit-rollback-"));
    expect(container).toBeDefined();
    expect(existsSync(join(root, container!, "target"))).toBe(true);
    expect(existsSync(join(root, container!, "replacement"))).toBe(true);

    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, container!), old, old);
    const result = await new FsTransaction(root).cleanupStaleRollback();
    expect(result.removed).toEqual([container!]);
    expect(existsSync(join(root, container!))).toBe(false);
  });

  it("enforces writeIfUnchanged's expected bytes when write already staged the path", async () => {
    writeFileSync(join(root, "owned.txt"), "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "first\n");
    await expect(tx.writeIfUnchanged("owned.txt", "second\n", "wrong\n")).rejects.toThrow(
      /changed before it could be staged/,
    );
    await tx.writeIfUnchanged("owned.txt", "second\n", "before\n");
    expect(tx.getStagedFiles()).toEqual([{ path: "owned.txt", content: "second\n" }]);
    await tx.commit();
    expect(readFileSync(join(root, "owned.txt"), "utf8")).toBe("second\n");
  });

  it("enforces absence when writeIfUnchanged follows a write to a new path", async () => {
    const tx = new FsTransaction(root);
    await tx.write("created.txt", "first\n");
    await expect(tx.writeIfUnchanged("created.txt", "second\n", "unexpected\n")).rejects.toThrow(
      /changed before it could be staged/,
    );
    await tx.writeIfUnchanged("created.txt", "second\n", null);
    await tx.commit();
    expect(readFileSync(join(root, "created.txt"), "utf8")).toBe("second\n");
  });

  it("treats a missing project root as empty and creates it on commit", async () => {
    const fresh = join(root, "fresh-root");
    const tx = new FsTransaction(fresh);
    expect(await tx.exists("a.txt")).toBe(false);
    expect(await tx.readText("a.txt")).toBeUndefined();
    await tx.write("a.txt", "top\n");
    await tx.write("nested/b.txt", "nested\n");
    await tx.commit();
    expect(readFileSync(join(fresh, "a.txt"), "utf8")).toBe("top\n");
    expect(readFileSync(join(fresh, "nested", "b.txt"), "utf8")).toBe("nested\n");
  });

  it("keeps the original bytes recoverable when an overwrite restore fails", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.commit();

    type CreateReplacement = (...args: unknown[]) => Promise<string>;
    const internals = tx as unknown as { createReplacement: CreateReplacement };
    const create = internals.createReplacement.bind(tx);
    internals.createReplacement = async (...args: unknown[]) => {
      const replacement = await create(...args);
      // Occupy the target after quarantine so linking the original back fails
      // with EEXIST.
      writeFileSync(path, "peer bytes\n");
      return replacement;
    };

    let error: unknown;
    try {
      await tx.rollback();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(FsRollbackError);
    const result = (error as FsRollbackError).result;
    const failure = result.failures.find((entry) => entry.path === "owned.txt");
    expect(failure?.recoveryPath).toBeDefined();
    const container = failure!.recoveryPath!;
    const replacement = join(root, ...container.split("/"), "replacement");
    expect(readFileSync(replacement, "utf8")).toBe("before\n");
    expect(readFileSync(path, "utf8")).toBe("peer bytes\n");

    // A retry that cannot make progress reports the same failure and must not
    // delete the preserved container.
    await expect(tx.rollback()).rejects.toBe(error);
    expect(readFileSync(replacement, "utf8")).toBe("before\n");

    // Explicit recovery: clear the collision, age the container, and let the
    // stale-container recovery put the original back.
    rmSync(path);
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(root, ...container.split("/")), old, old);
    await new FsTransaction(root).cleanupStaleRollback();
    expect(readFileSync(path, "utf8")).toBe("before\n");
  });

  it("enforces deleteIfUnchanged's expected bytes when delete already staged the path", async () => {
    writeFileSync(join(root, "owned.txt"), "before\n");
    const tx = new FsTransaction(root);
    await tx.delete("owned.txt");
    await expect(tx.deleteIfUnchanged("owned.txt", "wrong\n")).rejects.toThrow(
      /changed before it could be staged/,
    );
    await tx.deleteIfUnchanged("owned.txt", "before\n");
    expect(tx.getStagedDeletes()).toEqual(["owned.txt"]);
    await tx.commit();
    expect(existsSync(join(root, "owned.txt"))).toBe(false);
  });

  it("keeps the original replacement when quarantine release fails after a peer edit", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.commit();

    type RemoveEntry = (relPath: string) => Promise<void>;
    const internals = tx as unknown as { removeRollbackEntry: RemoveEntry };
    const remove = internals.removeRollbackEntry.bind(tx);
    let calls = 0;
    internals.removeRollbackEntry = async (relPath: string) => {
      calls += 1;
      if (calls === 1) {
        // A peer replaces the target entry (rename-over, not an in-place
        // write through the hard link), then releasing the quarantine fails.
        writeFileSync(join(root, "peer.txt"), "peer bytes\n");
        renameSync(join(root, "peer.txt"), path);
        throw new Error("simulated quarantine release failure");
      }
      return remove(relPath);
    };

    let error: unknown;
    try {
      await tx.rollback();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(FsRollbackError);
    const failure = (error as FsRollbackError).result.failures.find(
      (entry) => entry.path === "owned.txt",
    );
    expect(failure?.recoveryPath).toBeDefined();
    // The replacement is the only on-disk copy of the original bytes and must
    // survive the failed rollback.
    const replacement = join(root, ...failure!.recoveryPath!.split("/"), "replacement");
    expect(readFileSync(replacement, "utf8")).toBe("before\n");
    expect(readFileSync(path, "utf8")).toBe("peer bytes\n");
  });

  it("recovers a transient rollback failure on retry", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.commit();

    type CreateReplacement = (...args: unknown[]) => Promise<string>;
    const internals = tx as unknown as { createReplacement: CreateReplacement };
    const create = internals.createReplacement.bind(tx);
    let calls = 0;
    internals.createReplacement = async (...args: unknown[]) => {
      calls += 1;
      if (calls === 1) throw new Error("transient failure");
      return create(...args);
    };

    await expect(tx.rollback()).rejects.toMatchObject({ name: "FsRollbackError" });
    expect(await tx.rollback()).toEqual({
      success: true,
      restored: ["owned.txt"],
      removed: [],
      failures: [],
    });
    expect(readFileSync(path, "utf8")).toBe("before\n");
  });

  it("retries an incomplete commit rollback without losing the preserved original", async () => {
    const path = join(root, "owned.txt");
    writeFileSync(path, "before\n");
    writeFileSync(join(root, "blocked.txt.ghostinit-staging"), "peer transaction\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.write("blocked.txt", "blocked\n");

    type Hook = (...args: unknown[]) => Promise<unknown>;
    const internals = tx as unknown as { restoreOverwrittenOperation: Hook };
    const restore = internals.restoreOverwrittenOperation.bind(tx);
    let calls = 0;
    internals.restoreOverwrittenOperation = async (...args: unknown[]) => {
      calls += 1;
      if (calls === 1) throw new Error("transient rollback failure");
      return restore(...args);
    };

    await expect(tx.commit()).rejects.toMatchObject({ name: "FsRollbackError" });
    // The compensating rollback failed, so the published bytes are intact.
    expect(readFileSync(path, "utf8")).toBe("generated\n");

    // A later retry is compare-and-swap safe and restores the original.
    expect(await tx.rollback()).toMatchObject({ success: true, restored: ["owned.txt"] });
    expect(readFileSync(path, "utf8")).toBe("before\n");
  });

  it("never deletes a quarantine container whose compensating rollback failed", async () => {
    writeFileSync(join(root, "owned.txt"), "before\n");
    const peerStaging = join(root, "blocked.txt.ghostinit-staging");
    writeFileSync(peerStaging, "peer transaction\n");
    const tx = new FsTransaction(root);
    await tx.write("owned.txt", "generated\n");
    await tx.write("blocked.txt", "blocked\n");

    type Hook = (...args: unknown[]) => Promise<unknown>;
    const internals = tx as unknown as {
      removeQuarantine: Hook;
      restoreOverwrittenOperation: Hook;
    };
    internals.removeQuarantine = async () => {
      throw new Error("injected quarantine cleanup failure");
    };
    internals.restoreOverwrittenOperation = async () => {
      throw new Error("injected rollback failure");
    };

    let error: unknown;
    try {
      await tx.commit();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(FsRollbackError);
    expect((error as FsRollbackError).result.failures).toContainEqual(
      expect.objectContaining({ path: "owned.txt", action: "restore" }),
    );
    const container = readdirSync(root).find((name) => name.startsWith(".ghostinit-rollback-"));
    expect(container).toBeDefined();
    expect(readFileSync(join(root, container!, "displaced"), "utf8")).toBe("before\n");
    expect(readFileSync(peerStaging, "utf8")).toBe("peer transaction\n");
  });
});
