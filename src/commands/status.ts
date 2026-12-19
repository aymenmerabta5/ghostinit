/**
 * ghostinit status implementation.
 */

import { ExitCode } from "../lib/errors.js";
import { loadState } from "../lib/state.js";
import { lockPath } from "../lib/lock.js";
import { lstat, readFile } from "node:fs/promises";
import { envelope, printJson } from "../lib/json.js";
import type { GlobalOptions } from "./types.js";

/**
 * Mirrors the default lease TTL in `src/lib/lock.ts`. Status is read-only and
 * must not import the lease protocol's private constants; an owner file whose
 * mtime heartbeat is older than this is takeover-eligible, not active.
 */
const LOCK_TTL_MS = 5 * 60 * 1000;

export interface ProjectLockStatus {
  exists: boolean;
  state: "absent" | "active" | "stale" | "unreadable";
  takeoverEligible: boolean;
  ageMs?: number;
  expiresInMs?: number;
  owner?: { pid?: number; startTime?: string; host?: string };
}

/** Read-only view of the lock protocol's takeover eligibility. */
export async function inspectProjectLock(root: string): Promise<ProjectLockStatus> {
  const file = lockPath(root);
  let metadata;
  try {
    metadata = await lstat(file);
  } catch (error) {
    if ((error as { code?: string })?.code === "ENOENT") {
      return { exists: false, state: "absent", takeoverEligible: false };
    }
    return { exists: true, state: "unreadable", takeoverEligible: false };
  }
  const ageMs = Math.max(0, Date.now() - metadata.mtimeMs);
  const takeoverEligible = ageMs > LOCK_TTL_MS;
  let owner: ProjectLockStatus["owner"];
  try {
    const parsed = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      owner = {
        ...(typeof parsed.pid === "number" ? { pid: parsed.pid } : {}),
        ...(typeof parsed.startTime === "string" ? { startTime: parsed.startTime } : {}),
        ...(typeof parsed.host === "string" ? { host: parsed.host } : {}),
      };
    }
  } catch {
    // A malformed owner file is still governed by its heartbeat mtime.
  }
  return {
    exists: true,
    state: takeoverEligible ? "stale" : "active",
    takeoverEligible,
    ageMs,
    expiresInMs: Math.max(0, LOCK_TTL_MS - ageMs),
    ...(owner && Object.keys(owner).length > 0 ? { owner } : {}),
  };
}

interface StatusReport {
  project: string;
  runtime: string;
  version: string;
  modules: string[];
  generatedAt: string;
  lockActive: boolean;
  lockState?: ProjectLockStatus["state"];
  lockAgeMs?: number;
  lockExpiresInMs?: number;
  lockOwner?: ProjectLockStatus["owner"];
  // verbose fields
  mode?: string;
  framework?: string;
  billing?: string[];
  database?: string;
  apps?: string[];
  preset?: string;
  cache?: string;
  deploy?: string;
  procedures?: string[];
  checksumCount?: number;
  generatedBy?: string;
  stateSchemaVersion?: number;
  sourceStateVersion?: number;
  configHash?: string;
  normalizedConfigHash?: string;
  configChanged?: boolean;
  managedFileCount?: number;
  pendingOperation?: unknown;
  migrationHistory?: unknown[];
}

export async function statusCommand(_args: string[], options: GlobalOptions): Promise<number> {
  const start = Date.now();
  const state = await loadState(options.cwd);
  // A stale owner file is takeover-eligible, not an active lease. Reporting it
  // as active makes operators wait for a lock that acquireLock would replace.
  const lock = await inspectProjectLock(options.cwd);
  const lockActive = lock.state === "active" || lock.state === "unreadable";

  const isVerbose = Boolean(options.verbose);
  const isList = Boolean(options.list);

  const baseReport: StatusReport = {
    project: state?.project.name ?? "",
    runtime: state?.project.runtime ?? "",
    version: state?.project.version ?? "",
    modules: state?.modules ?? [],
    generatedAt: state?.generatedAt ?? "",
    lockActive,
    lockState: lock.state,
    lockAgeMs: lock.ageMs,
    lockExpiresInMs: lock.expiresInMs,
    lockOwner: lock.owner,
    stateSchemaVersion: state?.schemaVersion,
    sourceStateVersion: state?.sourceVersion,
    configChanged: state?.configChanged,
    pendingOperation: state?.pendingOperation,
  };

  let report: StatusReport & Record<string, unknown> = { ...baseReport };

  if (isVerbose && state) {
    report = {
      ...baseReport,
      mode: (state.project as unknown as Record<string, string>).mode ?? "",
      framework: (state.project as unknown as Record<string, string>).framework ?? "",
      billing: (state.project as unknown as Record<string, string[]>).billing ?? [],
      database: (state.project as unknown as Record<string, string>).database ?? "",
      apps: (state.project as unknown as Record<string, string[]>).apps ?? [],
      preset: (state.project as unknown as Record<string, string>).preset ?? "",
      cache: (state.project as unknown as Record<string, string>).cache ?? "",
      deploy: (state.project as unknown as Record<string, string>).deploy ?? "",
      procedures: state.procedures ?? [],
      checksumCount: Object.keys(state.checksums ?? {}).length,
      generatedBy: state.generatedBy ?? "",
      stateSchemaVersion: state.schemaVersion,
      sourceStateVersion: state.sourceVersion,
      configHash: state.configHash,
      normalizedConfigHash: state.normalizedConfigHash,
      configChanged: state.configChanged,
      managedFileCount: Object.keys(state.files).length,
      pendingOperation: state.pendingOperation,
      migrationHistory: state.migrationHistory,
    };
  }

  // --list for status: same as verbose but emphasize modules list; kept as alias for compatibility
  if (isList && !isVerbose && state) {
    // treat list as verbose-light: ensure procedures and checksumCount included
    report.procedures = state.procedures ?? [];
    report.checksumCount = Object.keys(state.checksums ?? {}).length;
  }

  if (!state) {
    options.logger.warn("No GhostInit project state found");
  }

  if (options.json) {
    printJson(
      envelope({
        success: !!state,
        exitCode: state ? ExitCode.OK : ExitCode.INVALID_STATE,
        data: report,
        error: state
          ? undefined
          : {
              message: "No GhostInit project state found",
              code: "INVALID_STATE",
              details: { cwd: options.cwd },
            },
        command: "status",
        durationMs: Date.now() - start,
      }),
    );
  } else {
    options.logger.info(`Project: ${report.project || "unknown"}`);
    options.logger.info(`Runtime: ${report.runtime || "unknown"}`);
    options.logger.info(`Version: ${report.version || "unknown"}`);
    if (isVerbose && state) {
      options.logger.info(`Mode: ${report.mode}`);
      options.logger.info(`Framework: ${report.framework}`);
      options.logger.info(`Database: ${report.database}`);
      options.logger.info(
        `Billing: ${(report.billing as string[] | undefined)?.join(", ") || "none"}`,
      );
      options.logger.info(`Apps: ${(report.apps as string[] | undefined)?.join(", ") || "none"}`);
      options.logger.info(`Preset: ${report.preset}`);
      options.logger.info(`Cache: ${report.cache}`);
      options.logger.info(`Deploy: ${report.deploy}`);
      options.logger.info(
        `Procedures: ${(report.procedures as string[] | undefined)?.join(", ") || "none"}`,
      );
      options.logger.info(`Checksums: ${report.checksumCount}`);
      options.logger.info(`Generated by: ${report.generatedBy}`);
      options.logger.info(
        `State: v${report.stateSchemaVersion} (loaded from v${report.sourceStateVersion})`,
      );
      options.logger.info(`Config changed: ${report.configChanged}`);
      options.logger.info(`Managed files: ${report.managedFileCount}`);
      if (report.pendingOperation) options.logger.warn("A managed operation is pending recovery");
      options.logger.info(`Generated at: ${report.generatedAt}`);
    } else {
      options.logger.info(`Generated at: ${report.generatedAt || "unknown"}`);
    }
    options.logger.info(`Modules: ${(report.modules || []).join(", ") || "none"}`);
    options.logger.info(
      report.lockState === "stale"
        ? `Lock: stale (takeover-eligible, ${Math.ceil((report.lockAgeMs ?? 0) / 1000)}s old)`
        : `Lock active: ${report.lockActive}`,
    );
    if (isVerbose) {
      options.logger.info(`Run with --json for full machine-readable output`);
    }
  }

  return state ? ExitCode.OK : ExitCode.INVALID_STATE;
}
