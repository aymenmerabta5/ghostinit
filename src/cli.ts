#!/usr/bin/env bun
/**
 * GhostInit CLI entry — slim orchestrator delegating to src/cli/* modules.
 * Keeps bin compatibility: dist/cli.js is bundled from this file.
 */

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { main } from "./cli/index.js";
import { commandFromArgv } from "./cli/main.js";
import { isJsonRequested } from "./cli/args.js";
import { ExitCode, exitCodeName } from "./lib/errors.js";
import { envelope, printJson } from "./lib/json.js";
import { redactText } from "./lib/logger.js";

function isDirectCliInvocation(): boolean {
  const entryPath = process.argv[1];
  if (!entryPath) return false;
  try {
    const isEntryFile = realpathSync(entryPath) === realpathSync(fileURLToPath(import.meta.url));
    return isEntryFile && (import.meta.main === true || typeof import.meta.main === "undefined");
  } catch {
    return false;
  }
}

if (isDirectCliInvocation()) {
  void main(process.argv).then(
    // Set the exit code instead of calling process.exit(): a large envelope
    // written to a pipe may still be buffered, and a hard exit truncates it.
    // Nothing here keeps the event loop alive, so Node exits after stdout drains.
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      const msg = redactText(String(error instanceof Error ? error.message : error));
      const maybeErr = error as { code?: unknown; message?: string };
      const codeProp = maybeErr?.code;
      const isParseError =
        codeProp === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ||
        codeProp === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE";
      // Honor a typed GhostinitError code when this last-resort handler ever
      // sees one; otherwise a parse error is INVALID_ARGUMENTS and any other
      // unexpected rejection is GENERAL_ERROR. A failed envelope can never
      // carry exit code 0.
      const typedCode =
        typeof codeProp === "number" && codeProp !== 0 ? (codeProp as number) : undefined;
      const exitCode = isParseError
        ? ExitCode.INVALID_ARGUMENTS
        : (typedCode ?? ExitCode.GENERAL_ERROR);
      if (isJsonRequested(process.argv)) {
        try {
          printJson(
            envelope({
              success: false,
              exitCode,
              error: { message: msg, code: exitCodeName(exitCode) },
              command: commandFromArgv(process.argv),
              durationMs: 0,
            }),
          );
        } catch {}
      } else {
        process.stderr.write(msg + "\n");
      }
      process.exitCode = exitCode;
    },
  );
}

export { main } from "./cli/index.js";
