import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkGitStatusOrFail } from "../../src/commands/git-safety.js";
import { GhostinitError } from "../../src/lib/errors.js";
import { Logger } from "../../src/lib/logger.js";

const roots: string[] = [];
const git = Bun.which("git");

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function root(prefix: string): string {
  const created = mkdtempSync(join(tmpdir(), prefix));
  roots.push(created);
  return created;
}

describe("checkGitStatusOrFail", () => {
  test("a directory outside Git is reported as not a repository", async () => {
    const status = await checkGitStatusOrFail(
      root("ghostinit-git-plain-"),
      new Logger({ quiet: true }),
    );
    expect(status).toEqual({ isRepo: false, dirty: false, untracked: [], modified: [] });
  });

  test("a Git failure that is not 'not a repository' fails closed", async () => {
    if (!git) return;
    const directory = root("ghostinit-git-corrupt-");
    expect(Bun.spawnSync([git, "init", "--quiet", directory]).exitCode).toBe(0);
    // A corrupt index makes `git status` fail without claiming the directory is
    // outside Git; silently disabling the dirty-tree guard would be unsafe.
    writeFileSync(join(directory, ".git", "index"), "garbage");

    await expect(
      checkGitStatusOrFail(directory, new Logger({ quiet: true })),
    ).rejects.toBeInstanceOf(GhostinitError);
  });
});
