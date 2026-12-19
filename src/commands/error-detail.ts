import { FsRollbackError } from "../lib/fs.js";

/**
 * Render an error for a command envelope or log line without discarding
 * structured recovery details. FsRollbackError and AggregateError carry the
 * paths that could not be restored; flattening them to `message` hides the
 * only actionable part of the failure.
 */
export function describeCommandError(error: unknown): string {
  if (error instanceof FsRollbackError) {
    const failures = error.result.failures.map((failure) => {
      const recovery = failure.recoveryPath ? `; recovery path: ${failure.recoveryPath}` : "";
      return `${failure.path} (${failure.action}: ${failure.reason}${recovery})`;
    });
    return failures.length > 0 ? `${error.message}: ${failures.join("; ")}` : error.message;
  }
  if (error instanceof AggregateError) {
    const nested = error.errors.map(describeCommandError).filter(Boolean);
    return nested.length > 0 ? `${error.message}: ${nested.join("; ")}` : error.message;
  }
  return error instanceof Error ? error.message : String(error);
}
