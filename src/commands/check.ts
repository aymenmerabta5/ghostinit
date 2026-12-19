/**
 * ghostinit check implementation.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { ExitCode, ProjectStateError } from "../lib/errors.js";
import { analyzeProject } from "../lib/architecture.js";
import { envelope, printJson } from "../lib/json.js";
import { loadState, stageState } from "../lib/state.js";
import type { State } from "../lib/config.js";
import type { GlobalOptions } from "./types.js";
import { getCapabilityScopedGlobalEnvKeys } from "../generation/capability-environment-sanitizer.js";
import { hashContent } from "../lib/checksum.js";
import { FsTransaction } from "../lib/fs.js";
import { acquireLock } from "../lib/lock.js";
import { describeCommandError } from "./error-detail.js";

export interface TurboEnvFixResult {
  fixed: boolean;
  wouldFix: boolean;
  failed: boolean;
  skipped: boolean;
  /** Deliberate safety refusal: report the guidance, but it is not a repair failure. */
  refused?: boolean;
  message: string;
}

export interface TurboEnvFixOptions {
  dryRun?: boolean;
  /** Already-loaded project state; loaded from `cwd` when omitted. */
  state?: State;
}

/**
 * Repair turbo.json globalEnv from the same manifest/capability policy that
 * generation applies. The expected list is derived from the resolved project
 * config, so a correct audience-filtered file is left byte-identical and an
 * unrelated Turbo repository (no GhostInit state) is never touched.
 *
 * The repair only rewrites a file whose bytes still match the managed baseline
 * recorded at generation time. Rewriting a locally edited file and blessing its
 * whole hash would make a later reconcile overwrite those edits silently, so a
 * mismatch is refused. The write itself is compare-and-swap (`writeIfUnchanged`)
 * so an edit racing the repair is never clobbered, and the managed-file record is
 * staged in the same transaction as the rewrite so a later sync does not mistake
 * our own repair for a user edit.
 */
export async function fixTurboEnv(
  cwd: string,
  logger: GlobalOptions["logger"],
  options: TurboEnvFixOptions = {},
): Promise<TurboEnvFixResult> {
  const skipped = (message: string): TurboEnvFixResult => ({
    fixed: false,
    wouldFix: false,
    failed: false,
    skipped: true,
    message,
  });
  const state = options.state ?? (await loadState(cwd));
  if (!state) return skipped("No GhostInit state found; leaving turbo.json untouched");
  if (state.sourceVersion === 1) {
    // Migrating V1 state requires writing ghostinit.config.json. A repair command
    // must not half-migrate: a V2 state without its desired config is unloadable.
    return {
      fixed: false,
      wouldFix: false,
      failed: false,
      skipped: true,
      refused: true,
      message:
        "GhostInit V1 project state must be upgraded before turbo.json can be repaired; run `ghostinit upgrade` first",
    };
  }
  const turboPath = join(cwd, "turbo.json");
  if (!existsSync(turboPath)) return skipped("turbo.json not found");
  try {
    const raw = await readFile(turboPath, "utf-8");
    const parsedUnknown = JSON.parse(raw) as unknown;
    if (
      parsedUnknown === null ||
      typeof parsedUnknown !== "object" ||
      Array.isArray(parsedUnknown)
    ) {
      return {
        fixed: false,
        wouldFix: false,
        failed: true,
        skipped: false,
        message: "Failed to fix turbo.json: expected a JSON object at the top level",
      };
    }
    const parsed = parsedUnknown as { globalEnv?: unknown; [k: string]: unknown };
    if (
      parsed.globalEnv !== undefined &&
      (!Array.isArray(parsed.globalEnv) ||
        parsed.globalEnv.some((entry) => typeof entry !== "string"))
    ) {
      return {
        fixed: false,
        wouldFix: false,
        failed: true,
        skipped: false,
        message: "Failed to fix turbo.json: globalEnv must be an array of strings",
      };
    }
    const expected = getCapabilityScopedGlobalEnvKeys(state.resolvedConfig);
    const actual = Array.isArray(parsed.globalEnv) ? parsed.globalEnv : [];
    // Turbo treats globalEnv as a set: a reordered but complete list is not
    // "wrong", so never churn a correct file just to normalize ordering.
    const sameEntries =
      actual.length === expected.length &&
      [...actual].sort().join("\u0000") === [...expected].sort().join("\u0000");
    if (sameEntries) {
      return {
        fixed: false,
        wouldFix: false,
        failed: false,
        skipped: false,
        message: "turbo.json globalEnv already in sync",
      };
    }
    const prior = state.files["turbo.json"];
    if (!prior) {
      // The repair contract is baseline-only: adopting an untracked file would
      // bless bytes GhostInit never wrote and later reconcile could overwrite
      // them silently. Reconcile ownership first instead.
      return {
        fixed: false,
        wouldFix: false,
        failed: false,
        skipped: true,
        refused: true,
        message:
          "turbo.json is not tracked by GhostInit; refusing to adopt it. Run `ghostinit sync` to reconcile managed files first",
      };
    }
    if (hashContent(raw) !== prior.contentHash) {
      return {
        fixed: false,
        wouldFix: false,
        failed: false,
        skipped: true,
        refused: true,
        message:
          "turbo.json was modified after GhostInit last wrote it; refusing to overwrite local edits. Revert them, or run `ghostinit sync` and resolve the reported conflict",
      };
    }
    const missing = expected.filter((k) => !actual.includes(k));
    const extra = actual.filter((k) => !expected.includes(k));
    parsed.globalEnv = expected;
    if (options.dryRun) {
      return {
        fixed: false,
        wouldFix: true,
        failed: false,
        skipped: false,
        message: `Would fix turbo.json globalEnv (${missing.length} added, ${extra.length} removed)`,
      };
    }
    const content = `${JSON.stringify(parsed, null, 2)}\n`;
    const record = {
      ...prior,
      contentHash: hashContent(content),
      size: Buffer.byteLength(content, "utf8"),
    };
    const tx = new FsTransaction(cwd);
    // Compare-and-swap against the bytes this repair planned from. A mid-flight
    // edit fails the transaction instead of being overwritten.
    await tx.writeIfUnchanged("turbo.json", content, raw);
    await stageState(tx, cwd, state.project, [], state.modules, state.procedures, {
      existingState: state,
      resolvedConfig: state.resolvedConfig,
      replaceFiles: { ...state.files, "turbo.json": record },
      desiredConfigAlreadyWritten: true,
    });
    await tx.commit();
    logger.info(`Fixed turbo.json globalEnv: ${missing.length} added, ${extra.length} removed`);
    return {
      fixed: true,
      wouldFix: true,
      failed: false,
      skipped: false,
      message: `turbo.json globalEnv fixed (${missing.length} added, ${extra.length} removed)`,
    };
  } catch (err) {
    return {
      fixed: false,
      wouldFix: false,
      failed: true,
      skipped: false,
      message: `Failed to fix turbo.json: ${describeCommandError(err)}`,
    };
  }
}

export async function checkCommand(_args: string[], options: GlobalOptions): Promise<number> {
  const start = Date.now();

  const state = await loadState(options.cwd);
  if (!state) {
    throw new ProjectStateError("No GhostInit project found in the current directory", {
      cwd: options.cwd,
    });
  }

  const wantsFix = Boolean(options.fix);
  const fixed: string[] = [];
  const wouldFix: string[] = [];
  const fixMessages: string[] = [];
  let fixFailed = false;

  if (wantsFix) {
    const lock = options.dryRun
      ? undefined
      : await acquireLock(options.cwd, options.logger, { force: options.force });
    try {
      // Another process may have changed the project while this command waited
      // for the lock. Repairs must plan from the state they hold the lock over,
      // not from the snapshot loaded before acquisition (same rule as add/upgrade).
      const repairState = options.dryRun ? state : ((await loadState(options.cwd)) ?? state);
      const turboFix = await fixTurboEnv(options.cwd, options.logger, {
        dryRun: options.dryRun,
        state: repairState,
      });
      if (turboFix.fixed) {
        fixed.push("turbo.json");
        fixMessages.push(turboFix.message);
      } else if (turboFix.wouldFix) {
        wouldFix.push("turbo.json");
        fixMessages.push(turboFix.message);
      } else if (turboFix.failed) {
        fixFailed = true;
        fixMessages.push(turboFix.message);
      } else if (
        turboFix.message !== "turbo.json globalEnv already in sync" &&
        turboFix.message !== "turbo.json not found"
      ) {
        fixMessages.push(turboFix.message);
      }
    } finally {
      try {
        await lock?.release();
      } catch (error) {
        // Repairs may already be committed; a release failure must not mask
        // the check result with a stale-lock error. The next run recovers it.
        options.logger.warn(
          `Project lock release failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  const findings = await analyzeProject(options.cwd);
  const blockers = findings.filter((f) => f.severity === "BLOCKER").length;
  const highs = findings.filter((f) => f.severity === "HIGH").length;
  const mediums = findings.filter((f) => f.severity === "MEDIUM").length;

  const passed = blockers === 0 && highs === 0 && !fixFailed;
  const durationMs = Date.now() - start;

  if (options.json) {
    printJson(
      envelope({
        success: passed,
        exitCode: passed ? ExitCode.OK : ExitCode.GENERAL_ERROR,
        data: {
          findings,
          summary: { blockers, highs, mediums },
          fixed: wantsFix ? fixed : undefined,
          wouldFix: wantsFix && options.dryRun ? wouldFix : undefined,
          fixMessages: wantsFix ? fixMessages : undefined,
        },
        error: passed
          ? undefined
          : {
              message: fixFailed
                ? "Turbo environment repair failed"
                : `Architecture check failed with ${blockers} blocker(s) and ${highs} high-severity finding(s)`,
              code: "GENERAL_ERROR",
              details: { blockers, highs, mediums, fixFailed },
            },
        command: "check",
        durationMs,
      }),
    );
    return passed ? ExitCode.OK : ExitCode.GENERAL_ERROR;
  }

  if (wantsFix && options.dryRun && wouldFix.length > 0) {
    options.logger.info(`[dry-run] Would auto-fix: ${wouldFix.join(", ")}`);
    for (const m of fixMessages) options.logger.info(m);
  } else if (wantsFix && fixed.length > 0) {
    options.logger.info(`Auto-fixed ${fixed.length} issue(s): ${fixed.join(", ")}`);
    for (const m of fixMessages) options.logger.info(m);
  } else if (wantsFix) {
    options.logger.info("No auto-fixable issues found. Remaining findings require manual fix.");
    for (const m of fixMessages) if (m) options.logger.info(m);
  }

  for (const finding of findings) {
    options.logger[finding.severity === "LOW" ? "warn" : "error"](
      `[${finding.severity}] ${finding.message} (${finding.rule})`,
      { file: finding.file },
    );
  }

  options.logger.info(
    `Check ${passed ? "passed" : "failed"} — ${findings.length} findings (${blockers} BLOCKER, ${highs} HIGH, ${mediums} MEDIUM) in ${durationMs}ms${wantsFix && fixed.length > 0 ? ` (fixed ${fixed.length})` : ""}`,
  );

  return passed ? ExitCode.OK : ExitCode.GENERAL_ERROR;
}
