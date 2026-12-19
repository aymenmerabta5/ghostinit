/**
 * Command-layer Git worktree guard.
 *
 * `checkGitStatus` in `lib/git.ts` deliberately collapses every Git failure to
 * "not a repository" so discovery-style callers can continue. Mutating commands
 * cannot make that assumption: dubious ownership, a corrupt index, or lock
 * contention is not evidence that the directory is outside Git. Silently
 * treating those errors as "no repository" disables the dirty-worktree guard
 * for create/add/sync. This adapter classifies the failure instead: only an
 * actual "not a git repository" response (or a missing Git executable, where
 * no worktree can be inspected) is a non-repository.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ExitCode, GhostinitError } from "../lib/errors.js";
import type { GitStatus } from "../lib/git.js";
import type { Logger } from "../lib/logger.js";

const exec = promisify(execFile);

const NOT_A_REPOSITORY: GitStatus = {
  isRepo: false,
  dirty: false,
  untracked: [],
  modified: [],
};

function parseStatus(stdout: string): GitStatus {
  const lines = stdout.split("\n").filter(Boolean);
  const untracked: string[] = [];
  const modified: string[] = [];
  for (const line of lines) {
    const status = line.slice(0, 2);
    const file = line.slice(3);
    if (status.includes("?")) untracked.push(file);
    else modified.push(file);
  }
  return { isRepo: true, dirty: lines.length > 0, untracked, modified };
}

function errorDetail(error: unknown): string {
  const stderr = String((error as { stderr?: unknown })?.stderr ?? "").trim();
  if (stderr.length > 0) return stderr;
  return error instanceof Error ? error.message : String(error);
}

export async function checkGitStatusOrFail(root: string, logger: Logger): Promise<GitStatus> {
  try {
    const { stdout } = await exec("git", ["status", "--porcelain=v1", "--untracked-files=all"], {
      cwd: root,
      windowsHide: true,
    });
    return parseStatus(stdout);
  } catch (error: unknown) {
    const code = (error as { code?: unknown })?.code;
    const detail = errorDetail(error);
    if (code === "ENOENT") {
      logger.debug("Git executable not found; the worktree guard cannot run", { root });
      return NOT_A_REPOSITORY;
    }
    if (/not a git repository/i.test(detail)) {
      logger.debug("Path is not inside a Git repository", { root });
      return NOT_A_REPOSITORY;
    }
    // Fail closed: an unreadable worktree may be dirty, and mutating it without
    // --force after a half-answer from Git would risk overwriting user changes.
    throw new GhostinitError(
      `Git worktree safety check failed for ${root}: ${detail}. Resolve the Git error, or rerun with --force to skip the dirty-tree guard.`,
      ExitCode.GENERAL_ERROR,
      { root, cause: detail },
    );
  }
}
