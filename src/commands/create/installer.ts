// @allow-long 599: candidate process sequencing and transactional state finalization form one install protocol
import { access, lstat, mkdtemp, readFile, readdir, rename, rm, rmdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { runtime as toolchainRuntime } from "../../../packages/versions/src/index.js";
import type { SecretMaterializerPort } from "../../application/ports/secret-materializer.js";
import type { GenerationPlan, SelfIssuedSecretOperation } from "../../domain/generation/types.js";
import type { DesiredProjectConfig, ResolvedProjectConfig } from "../../domain/project/config.js";
import { FileSecretMaterializer } from "../../generation/secret-materializer.js";
import { resolvedToLegacyRenderConfig } from "../../generation/resolved-template-compiler.js";
import {
  canonicalizeGenerationPlan,
  isGenerationFormatPath,
} from "../../generation/plan-formatter.js";
import {
  relativeChecksum,
  hashContent,
  isDriftTracked,
  type ChecksumEntry,
} from "../../lib/checksum.js";
import { PROJECT_CONFIG_FILE, type ProjectConfig, type State } from "../../lib/config.js";
import { parseDotenvAssignments, replaceEffectiveDotenvAssignment } from "../../lib/dotenv.js";
import { ConflictError, GenerationError } from "../../lib/errors.js";
import { FsRollbackError, FsTransaction } from "../../lib/fs.js";
import { assertCleanGit, type GitStatus } from "../../lib/git.js";
import type { Logger } from "../../lib/logger.js";
import { acquireLock, type LockOwner } from "../../lib/lock.js";
import { runDependencySecurity } from "../../lib/dependency-security/runtime.js";
import { loadDesiredProjectConfig } from "../../lib/project-config.js";
import { dependencySecurityPolicy } from "../../templates/tooling/dependency-security-policy.js";
import { recompileInstalledSecurityPlan } from "./security-plan.js";
import {
  createNativeInstallLifecycle,
  InstallerNativeRecoveryError,
} from "./native-install-lifecycle.js";
import type { DependencySecurityCreateLifecycle } from "../../lib/dependency-security/runtime-types.js";
import {
  createGenerationPlanState,
  createManagedFileStateFromPlan,
  loadState,
  saveState,
  stageState,
  validateStateCompatibility,
} from "../../lib/state.js";
import {
  buildProjectGenerationPlan,
  canonicalDesiredProjectConfig,
} from "../../templates/default.js";
import type { GlobalOptions } from "../types.js";
import { checkGitStatusOrFail } from "../git-safety.js";
import {
  InstallerProcessTreeError,
  InstallerContainmentUnavailableError,
  InstallerInterruptedError,
  discoverCanonicalBunExecutable as discoverBunExecutable,
  resolveCanonicalBunExecutable as resolveBunExecutable,
  runInstallerCommand as superviseInstallerCommand,
  runSupervisedCommand as superviseCommand,
  type BunDiscoveryDependencies,
  type InstallerCommandInput,
  type SupervisedCommandInput,
  type SupervisedCommandResult,
} from "../../lib/process-supervisor.js";

export {
  buildInstallEnv,
  INSTALL_TIMEOUT_MS,
  InstallerProcessTreeError,
  InstallerContainmentUnavailableError,
  InstallerInterruptedError,
  advanceWindowsJobControllerState,
  type BunDiscoveryDependencies,
  type InstallerSignalSource,
  type InstallerCommandInput,
  type SupervisedCommandInput,
  type SupervisedCommandResult,
  type WindowsJobControllerState,
} from "../../lib/process-supervisor.js";

/** Compatibility entrypoint bound to the host's catalog runtime pin. */
export function discoverCanonicalBunExecutable(
  env: NodeJS.ProcessEnv = process.env,
  overrides: Partial<BunDiscoveryDependencies> = {},
): string | undefined {
  return discoverBunExecutable(toolchainRuntime.bun, env, overrides);
}

export function resolveCanonicalBunExecutable(): string {
  return resolveBunExecutable(toolchainRuntime.bun);
}

export function runSupervisedCommand(
  args: SupervisedCommandInput,
): Promise<SupervisedCommandResult> {
  return superviseCommand(args, toolchainRuntime.bun);
}

export function runInstallerCommand(args: InstallerCommandInput): Promise<void> {
  return superviseInstallerCommand(args, toolchainRuntime.bun);
}

class InstallerRollbackError extends AggregateError {
  readonly originalError: unknown;

  constructor(originalError: unknown, rollbackErrors: readonly unknown[]) {
    const failures = [originalError, ...rollbackErrors].filter(
      (error, index, all) => all.indexOf(error) === index,
    );
    const affected = rollbackErrors
      .filter((error): error is FsRollbackError => error instanceof FsRollbackError)
      .flatMap(({ result }) => result.failures.map(({ path }) => path));
    super(
      failures,
      `Operation failed and filesystem rollback was incomplete${affected.length > 0 ? ` for: ${[...new Set(affected)].join(", ")}` : ""}`,
      { cause: originalError },
    );
    this.name = "InstallerRollbackError";
    this.originalError = originalError;
  }
}

async function rollbackTransactions(
  originalError: unknown,
  transactions: readonly FsTransaction[],
): Promise<void> {
  const rollbackErrors: unknown[] = [];
  for (const transaction of new Set(transactions)) {
    try {
      await transaction.rollback();
    } catch (error) {
      rollbackErrors.push(error);
    }
  }
  if (rollbackErrors.length > 0) {
    throw new InstallerRollbackError(originalError, rollbackErrors);
  }
}

interface SecurityInstallContext {
  readonly logger: GlobalOptions["logger"];
  readonly leaseOwner?: LockOwner;
  readonly onTransactionCommitted: (transaction: FsTransaction) => void;
  readonly createLifecycle?: DependencySecurityCreateLifecycle;
}

async function runInstall(
  cwd: string,
  runtime: "node" | "bun",
  onContainmentFallback?: (message: string) => void,
  context?: SecurityInstallContext,
): Promise<void> {
  void runtime;
  const { resolved } = await loadDesiredProjectConfig(cwd);
  const result = await runDependencySecurity({
    cwd,
    mode: "install",
    bootstrap: true,
    policy: dependencySecurityPolicy(
      resolved.apps.some((app) => app.target === "expo"),
      resolved.apps.some((app) => app.target === "nextjs" && app.deploy === "cloudflare"),
      resolved.apps.some((app) => app.target === "expo"),
      resolved.apps.some((app) => app.target === "electron"),
      resolved.apps.some((app) => app.deploy === "cloudflare"),
    ),
    logger: context?.logger,
    leaseOwner: context?.leaseOwner,
    onTransactionCommitted: context?.onTransactionCommitted,
    createLifecycle: context?.createLifecycle,
    onContainmentFallback,
    verifyProject: false,
  });
  if (!result.installedVerified || result.status === "blocked" || result.status === "failed") {
    throw new Error(result.message ?? "Dependency security installation could not be verified");
  }
  if (result.status === "partial")
    context?.logger.warn(
      result.message ?? "Lower-severity dependency findings still require review",
    );
}

async function runFormat(
  cwd: string,
  runtime: "node" | "bun",
  generatedPaths: readonly string[],
  onContainmentFallback?: (message: string) => void,
): Promise<void> {
  void runtime;
  const paths = [...new Set(generatedPaths.filter(isGenerationFormatPath))].sort();
  let batch: string[] = [];
  let batchLength = 0;
  const flush = async (): Promise<void> => {
    if (batch.length === 0) return;
    await runInstallerCommand({
      command: resolveCanonicalBunExecutable(),
      argv: ["x", "--no-install", "oxfmt", "--write", ...batch],
      cwd,
      label: "bun x oxfmt",
      timeoutMs: 120_000,
      onContainmentFallback,
    });
    batch = [];
    batchLength = 0;
  };
  for (const path of paths) {
    if (batch.length > 0 && batchLength + path.length + 1 > 12_000) await flush();
    batch.push(path);
    batchLength += path.length + 1;
  }
  await flush();
}

async function runVerification(
  cwd: string,
  runtime: "node" | "bun",
  onContainmentFallback?: (message: string) => void,
): Promise<void> {
  void runtime;
  // Shared security installation already ends with the installed patch and vulnerability
  // audit. Keep that expensive network gate single-owner and use this phase for
  // the generated TypeScript verification only.
  await runInstallerCommand({
    command: resolveCanonicalBunExecutable(),
    argv: ["run", "typecheck"],
    cwd,
    label: "bun run typecheck",
    timeoutMs: 300_000,
    onContainmentFallback,
  });
}

export interface InstallInput {
  readonly projectName: string;
  readonly projectRoot: string;
  readonly desiredConfig: DesiredProjectConfig;
  readonly resolvedConfig: ResolvedProjectConfig;
  readonly options: GlobalOptions;
  readonly noInstall: boolean;
  /** Create command uses this to fail closed if the destination already exists. */
  readonly requireAbsentTarget?: boolean;
}

export interface DryRunFile {
  readonly path: string;
  readonly size: number;
  readonly bytes: number;
}

export interface InstallerDependencies {
  readonly checkGitStatus: (root: string, logger: Logger) => Promise<GitStatus>;
  readonly assertCleanGit: typeof assertCleanGit;
  readonly acquireLock: typeof acquireLock;
  readonly createTransaction: (root: string) => FsTransaction;
  readonly readFile: typeof readFile;
  readonly loadState: typeof loadState;
  readonly saveState: typeof saveState;
  /** Stages state into a caller-owned transaction (the merge finalization). */
  readonly stageState: typeof stageState;
  readonly runInstall: typeof runInstall;
  readonly runFormat: typeof runFormat;
  readonly runVerification: typeof runVerification;
  readonly formatGenerationPlan: typeof canonicalizeGenerationPlan;
  /**
   * When a transaction is supplied, the materializer stages its writes there
   * and the installer owns commit/rollback. Without one it keeps its own
   * self-contained transaction for callers outside the install protocol.
   */
  readonly createSecretMaterializer: (
    root: string,
    transaction?: FsTransaction,
  ) => SecretMaterializerPort;
}

const defaultDependencies: InstallerDependencies = {
  checkGitStatus: checkGitStatusOrFail,
  assertCleanGit,
  acquireLock,
  createTransaction: (root) => new FsTransaction(root),
  readFile,
  loadState,
  saveState,
  stageState,
  runInstall,
  runFormat,
  runVerification,
  formatGenerationPlan: canonicalizeGenerationPlan,
  createSecretMaterializer: (root, transaction) =>
    new FileSecretMaterializer(root, undefined, transaction),
};

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if ((error as { code?: string })?.code === "ENOENT") return false;
    throw error;
  }
}

async function readOptionalText(
  read: InstallerDependencies["readFile"],
  root: string,
  relativePath: string,
): Promise<string | null> {
  try {
    return await read(join(root, ...relativePath.split("/")), "utf8");
  } catch (error) {
    if ((error as { code?: string })?.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * Local runtime environment files are operator-owned after their first write.
 * A merge must preserve every real value they contain and only fill fields that
 * are absent, empty, or still a generated placeholder (the same seed-once rule
 * reconciliation applies).
 */
function isLocalEnvironmentPath(path: string): boolean {
  return (
    path === ".env.local" ||
    path.endsWith("/.env.local") ||
    path === ".dev.vars" ||
    path.endsWith("/.dev.vars")
  );
}

function isPlaceholderEnvironmentValue(value: string | undefined): boolean {
  return (
    value === undefined ||
    value.trim().length === 0 ||
    /^REPLACE_WITH_[A-Z0-9_]+$/.test(value.trim())
  );
}

/**
 * Keep the operator's existing environment document, replacing only fields
 * whose current value is a placeholder and appending planned fields that are
 * missing. Comments, ordering, and operator-only fields survive untouched.
 */
export function mergeSeedOnceEnvironment(existing: string | null, planned: string): string {
  if (existing === null) return planned;
  const plannedFields = parseDotenvAssignments(planned);
  const existingFields = parseDotenvAssignments(existing);
  const newline = existing.includes("\r\n") ? "\r\n" : "\n";
  let merged = existing;
  const missing: Array<{ field: string; value: string }> = [];
  for (const [field, value] of plannedFields) {
    if (!existingFields.has(field)) {
      missing.push({ field, value });
      continue;
    }
    if (!isPlaceholderEnvironmentValue(existingFields.get(field))) continue;
    // Classification reads the last assignment of a duplicated key, so the
    // replacement must target that same occurrence. A first-match replace
    // could overwrite an operator's real secret while the placeholder that
    // shadows it stayed effective.
    merged = replaceEffectiveDotenvAssignment(merged, field, value).content;
  }
  if (missing.length === 0) return merged;
  const prefix = merged.length === 0 || merged.endsWith("\n") ? merged : `${merged}${newline}`;
  return `${prefix}${missing.map(({ field, value }) => `${field}=${value}`).join(newline)}${newline}`;
}

/**
 * Review a non-empty destination before `--force` merges a generated plan into
 * it. `--force` may overwrite files it was explicitly pointed at, but it never
 * bypasses a conflict with a managed file whose tracked bytes were edited.
 * Local environment files are excluded: they are seed-once operator inputs, so
 * their existing values are preserved by the merge instead of treated as a
 * managed-file conflict.
 * Returns the destination bytes observed for every planned path so the effect
 * transaction can refuse a concurrent change instead of silently replacing it.
 */
async function reviewMergeDestination(
  projectRoot: string,
  plan: GenerationPlan,
  compatibilityConfig: ProjectConfig,
  dependencies: InstallerDependencies,
): Promise<Map<string, string | null>> {
  const baselines = new Map<string, string | null>();
  for (const file of plan.files) {
    baselines.set(
      file.physicalPath,
      await readOptionalText(dependencies.readFile, projectRoot, file.physicalPath),
    );
  }
  const state = await dependencies.loadState(projectRoot);
  if (!state) return baselines;
  validateStateCompatibility(state, compatibilityConfig);
  // Bytes recorded as the *target* of an interrupted operation are recovery
  // residue, not user edits: a crash can leave them on disk with older state.
  const interruptedTargets = new Map(
    (state.pendingOperation?.changes ?? []).map((change) => [change.path, change.afterHash]),
  );
  const conflicts = plan.files.flatMap((file) => {
    // Seed-once local environment files merge operator values instead of
    // being overwritten, so an operator edit is not a managed-file conflict.
    if (isLocalEnvironmentPath(file.physicalPath)) return [];
    const prior = state.files[file.physicalPath];
    const actual = baselines.get(file.physicalPath);
    if (!prior || actual === null || actual === undefined) return [];
    const actualHash = hashContent(actual);
    if (actualHash === prior.contentHash) return [];
    const proposedHash = hashContent(file.content);
    // A previous forced merge may have committed exactly these planned bytes
    // and then crashed before persisting state (its finalization used two
    // transactions). That is not a user edit: the destination already matches
    // the plan, so retrying is safe and must converge instead of demanding a
    // restore. The observed bytes stay the transaction baseline.
    if (actualHash === proposedHash) return [];
    if (interruptedTargets.get(file.physicalPath) === actualHash) return [];
    return [
      {
        path: file.physicalPath,
        reason: "content-hash-mismatch" as const,
        expectedHash: prior.contentHash,
        actualHash,
        proposedHash,
      },
    ];
  });
  if (conflicts.length > 0) {
    throw new ConflictError(
      "Managed-file conflicts prevent forced initialization; the listed files differ from both the tracked state and the proposed generation (usually local edits). Review or restore them first, or run `ghostinit sync` to reconcile.",
      { conflicts },
    );
  }
  return baselines;
}

async function assertMergeDestinationUnchanged(
  projectRoot: string,
  plan: GenerationPlan,
  baselines: ReadonlyMap<string, string | null>,
  dependencies: InstallerDependencies,
): Promise<void> {
  for (const file of plan.files) {
    const baseline = baselines.get(file.physicalPath) ?? null;
    const current = await readOptionalText(dependencies.readFile, projectRoot, file.physicalPath);
    if (current !== baseline) {
      throw new ConflictError(
        `Destination file changed while the project was being generated: ${file.physicalPath}`,
        { path: file.physicalPath },
      );
    }
  }
}

function candidatePrefix(projectRoot: string): string {
  return join(dirname(projectRoot), `.${basename(projectRoot)}.ghostinit-candidate-`);
}

/**
 * Bound the orphan sweep: a crashed create can leave a full candidate
 * (including node_modules) beside the destination forever. Age is the only
 * ownership signal available across processes, so a candidate is removed only
 * after a long idle period; an active install keeps rewriting its files, which
 * refreshes the directory mtime. Scan and removal are both capped so a create
 * never pays an unbounded directory walk.
 */
const ORPHAN_CANDIDATE_TTL_MS = 24 * 60 * 60 * 1000;
const ORPHAN_CANDIDATE_SCAN_LIMIT = 32;
const ORPHAN_CANDIDATE_REMOVE_LIMIT = 8;

async function cleanupOrphanedCandidates(projectRoot: string): Promise<void> {
  const parent = dirname(projectRoot);
  const prefix = candidatePrefix(projectRoot);
  const namePrefix = basename(prefix);
  let entries;
  try {
    entries = await readdir(parent, { withFileTypes: true });
  } catch {
    return;
  }
  let scanned = 0;
  let removed = 0;
  for (const entry of entries) {
    if (removed >= ORPHAN_CANDIDATE_REMOVE_LIMIT || scanned >= ORPHAN_CANDIDATE_SCAN_LIMIT) break;
    if (!entry.isDirectory() || !entry.name.startsWith(namePrefix)) continue;
    scanned += 1;
    const path = join(parent, entry.name);
    try {
      const metadata = await lstat(path);
      if (!metadata.isDirectory() || metadata.isSymbolicLink()) continue;
      if (Date.now() - metadata.mtimeMs < ORPHAN_CANDIDATE_TTL_MS) continue;
      await rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      removed += 1;
    } catch {
      // A live, foreign, or permission-denied candidate is never deleted
      // through an error path; it stays for a later bounded sweep.
    }
  }
}

async function privateCandidateRoot(
  projectRoot: string,
  requireAbsentTarget: boolean,
): Promise<{
  readonly root: string;
  readonly publish: boolean;
  readonly mergeIntoExisting: boolean;
  readonly isPrivate: boolean;
}> {
  await cleanupOrphanedCandidates(projectRoot);
  if (await pathExists(projectRoot)) {
    if (requireAbsentTarget) {
      throw new ConflictError(`Target directory already exists: ${projectRoot}`);
    }
    if ((await readdir(projectRoot)).length === 0) {
      return { root: projectRoot, publish: false, mergeIntoExisting: false, isPrivate: false };
    }
    return {
      root: await mkdtemp(candidatePrefix(projectRoot)),
      publish: false,
      mergeIntoExisting: true,
      isPrivate: true,
    };
  }
  return {
    root: await mkdtemp(candidatePrefix(projectRoot)),
    publish: true,
    mergeIntoExisting: false,
    isPrivate: true,
  };
}

async function discardPrivateCandidate(root: string, isPrivate: boolean): Promise<void> {
  if (!isPrivate) return;
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

/**
 * Lock path for a destination that does not exist yet. Acquiring a lock
 * creates its root directory, but the completed candidate is published by
 * renaming onto an absent destination, so creating the destination early would
 * both break publication and leave an empty directory after a failure. A
 * deterministic sibling gate gives the same destination-scoped mutual
 * exclusion: two creates for one destination contend on one path.
 */
function createLockRoot(projectRoot: string): string {
  return join(dirname(projectRoot), `.${basename(projectRoot)}.ghostinit-lock`);
}

/**
 * A pending operation records hashes of the configuration it was planned
 * against. Accepting a new configuration (a forced re-init) while keeping it
 * makes every later reconcile report `pending-operation-mismatch` with no
 * command able to clear it. Preserve it only when it still describes the
 * accepted configuration; otherwise drop it so the next sync/upgrade can
 * rebuild a coherent plan.
 */
function pendingOperationForAcceptedConfig(
  existing: State | undefined,
  configHash: string,
): { pendingOperation?: null } {
  if (!existing?.pendingOperation) return {};
  if (existing.pendingOperation.configHash === configHash) return {};
  return { pendingOperation: null };
}

/** Best-effort removal of the sibling destination gate once it is empty. */
async function removeEmptyLockRoot(lockRoot: string): Promise<void> {
  try {
    await rmdir(lockRoot);
  } catch {
    // Another create holds (or is about to hold) the gate, or it is gone.
  }
}

function discoverModules(plan: GenerationPlan, mode: ProjectConfig["mode"]): string[] {
  const prefix = mode === "single" ? "src/server/modules/" : "packages/modules/src/";
  return [
    ...new Set(
      plan.files
        .map(({ physicalPath }) => {
          if (!physicalPath.startsWith(prefix)) return "";
          const relative = physicalPath.slice(prefix.length);
          return relative.includes("/") ? relative.split("/")[0] : "";
        })
        .filter(Boolean),
    ),
  ].sort();
}

function discoverProcedures(plan: GenerationPlan, mode: ProjectConfig["mode"]): string[] {
  const prefix = mode === "single" ? "src/server/api/procedures/" : "packages/api/src/procedures/";
  return plan.files
    .map(({ physicalPath }) =>
      physicalPath.startsWith(prefix) && physicalPath.endsWith(".ts")
        ? physicalPath.slice(prefix.length, -3)
        : "",
    )
    .filter((name) => name.length > 0 && !name.includes("/"))
    .sort();
}

export interface ProjectInstallResult {
  readonly filesWritten: number;
  readonly installFailed: boolean;
  readonly stagedFiles?: readonly DryRunFile[];
  readonly totalBytes?: number;
  readonly isDryRun: boolean;
  readonly plan: GenerationPlan;
  readonly resolvedProjectConfig: ResolvedProjectConfig;
  /** False when the candidate was discarded and no project files were retained. */
  readonly retained?: boolean;
  /** Candidate files written and then discarded after a failed installation. */
  readonly discardedFiles?: number;
}

export async function runProjectInstall(
  input: InstallInput,
  overrides: Partial<InstallerDependencies> = {},
): Promise<ProjectInstallResult> {
  const {
    projectRoot,
    desiredConfig,
    resolvedConfig,
    options,
    noInstall,
    requireAbsentTarget = false,
  } = input;
  let finalDesiredConfig = desiredConfig;
  let finalResolvedConfig = resolvedConfig;
  let compatibilityConfig = resolvedToLegacyRenderConfig(resolvedConfig);
  // The initial production render is pure. Verified security pin changes may
  // produce a second explicit plan before candidate byte/state attestation.
  const rawPlan = buildProjectGenerationPlan(resolvedConfig, { desiredConfig });
  let plan = await (overrides.formatGenerationPlan ?? defaultDependencies.formatGenerationPlan)(
    rawPlan,
  );

  const dependencies = { ...defaultDependencies, ...overrides };

  if (options.dryRun) {
    // Mirror the real run's read-only destination guards. A dry run must not
    // report success where the real command would refuse a dirty worktree or a
    // managed-file conflict.
    if (requireAbsentTarget && (await pathExists(projectRoot))) {
      throw new ConflictError(`Target directory already exists: ${projectRoot}`);
    }
    if (await pathExists(projectRoot)) {
      const gitStatus = await dependencies.checkGitStatus(projectRoot, options.logger);
      dependencies.assertCleanGit(gitStatus, options.force, options.logger);
      if ((await readdir(projectRoot)).length > 0) {
        await reviewMergeDestination(projectRoot, plan, compatibilityConfig, dependencies);
      }
    }
    const stagedFiles = plan.files.map((file) => {
      const bytes = Buffer.byteLength(file.content, "utf8");
      return { path: file.physicalPath, size: bytes, bytes };
    });
    return {
      filesWritten: stagedFiles.length,
      installFailed: false,
      stagedFiles,
      totalBytes: stagedFiles.reduce((sum, file) => sum + file.bytes, 0),
      isDryRun: true,
      plan,
      resolvedProjectConfig: resolvedConfig,
    };
  }

  // Resolve and version-check Bun before creating a candidate or acquiring its
  // lock. A Node-hosted CLI may need to probe several PATH candidates, and no
  // transaction should exist while that bounded discovery runs.
  if (!noInstall && overrides.runInstall === undefined) resolveCanonicalBunExecutable();
  const candidate = await privateCandidateRoot(projectRoot, requireAbsentTarget);
  // The destination is the unit of serialization. An absent destination is
  // guarded by a sibling gate because the lock root must exist before the
  // candidate is published onto an absent path.
  const lockRoot = candidate.publish ? createLockRoot(projectRoot) : projectRoot;
  let release: (() => Promise<void>) | undefined;
  let installLeaseOwner: LockOwner | undefined;
  const securityTransactions: FsTransaction[] = [];
  let nativeLifecycle: ReturnType<typeof createNativeInstallLifecycle> | undefined;
  let candidateTx: FsTransaction;
  let finalizationTx: FsTransaction | undefined;
  let mergeBaselines: Map<string, string | null> | undefined;
  let mergeContents: Map<string, string> | undefined;
  try {
    // The destination is the unit of protection. Checking the private
    // candidate would inspect the enclosing repository instead: a brand-new
    // project inside any dirty checkout would fail with GIT_DIRTY_ERROR even
    // though nothing in the requested directory exists yet.
    const gitStatus = (await pathExists(projectRoot))
      ? await dependencies.checkGitStatus(projectRoot, options.logger)
      : { isRepo: false, dirty: false, untracked: [], modified: [] };
    dependencies.assertCleanGit(gitStatus, options.force, options.logger);
    const acquired = await dependencies.acquireLock(lockRoot, options.logger, {
      force: options.force,
    });
    release = acquired.release;
    // The destination lease serializes whole operations. Dependency security
    // can only reuse it when the candidate IS the locked root: its lease check
    // reads the candidate's own .ghostinit.lock. A private candidate instead
    // gets its own short-lived security lease inside the destination lease.
    installLeaseOwner = lockRoot === candidate.root ? acquired.owner : undefined;
    if (candidate.mergeIntoExisting) {
      // Review while the destination lock is held so the observed baselines
      // cannot be invalidated by another cooperating create/init.
      mergeBaselines = await reviewMergeDestination(
        projectRoot,
        plan,
        compatibilityConfig,
        dependencies,
      );
    }
    if (!candidate.isPrivate && !noInstall)
      nativeLifecycle = createNativeInstallLifecycle(candidate.root);
    candidateTx = dependencies.createTransaction(candidate.root);
  } catch (error) {
    await release?.().catch(() => undefined);
    await discardPrivateCandidate(candidate.root, candidate.isPrivate).catch(() => undefined);
    if (candidate.publish) await removeEmptyLockRoot(lockRoot);
    throw error;
  }
  let released = false;
  let retainLease = false;
  const safeRelease = async () => {
    if (released || retainLease) return;
    released = true;
    await release?.();
  };

  let effectTx = candidateTx;
  let effectRoot = candidate.root;
  let finalizationStarted = false;
  try {
    for (const file of plan.files) await candidateTx.write(file.physicalPath, file.content);
    const candidateCommit = await candidateTx.commit();
    let written = candidateCommit.written;

    if (!noInstall) {
      let containmentFallbackReported = false;
      const reportContainmentFallback = (message: string): void => {
        if (containmentFallbackReported) return;
        containmentFallbackReported = true;
        options.logger.warn(message);
      };
      options.logger.info("Installing dependencies and verifying candidate...", {
        packageManager: resolvedConfig.packageManager,
      });
      try {
        // The sanitized environment and placeholder-only plan ensure lifecycle
        // scripts and verification cannot observe generated secret material.
        await dependencies.runInstall(candidate.root, "bun", reportContainmentFallback, {
          logger: options.logger,
          leaseOwner: installLeaseOwner,
          onTransactionCommitted: (transaction) => securityTransactions.push(transaction),
          createLifecycle: nativeLifecycle?.runtime,
        });
        const secured = await recompileInstalledSecurityPlan(
          candidate.root,
          finalDesiredConfig,
          finalResolvedConfig,
          plan,
          dependencies.formatGenerationPlan,
          dependencies.readFile,
        );
        finalDesiredConfig = secured.desired;
        finalResolvedConfig = secured.resolved;
        plan = secured.plan;
        compatibilityConfig = resolvedToLegacyRenderConfig(finalResolvedConfig);
        await dependencies.runFormat(
          candidate.root,
          "bun",
          plan.files.map(({ physicalPath }) => physicalPath),
          reportContainmentFallback,
        );
        await dependencies.runVerification(candidate.root, "bun", reportContainmentFallback);
      } catch (error) {
        options.logger.error(
          `Installation, formatting, or verification failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        if (
          error instanceof InstallerProcessTreeError ||
          error instanceof InstallerInterruptedError
        ) {
          throw error;
        }
        if (!candidate.isPrivate) {
          await nativeLifecycle?.preserveAfterNativeStart(false, error);
          await rollbackTransactions(
            error,
            [...securityTransactions].reverse().concat(candidateTx),
          );
        }
        await safeRelease();
        try {
          await discardPrivateCandidate(candidate.root, candidate.isPrivate);
        } catch (cleanupError) {
          throw new InstallerRollbackError(error, [cleanupError]);
        }
        return {
          filesWritten: written.length,
          installFailed: true,
          isDryRun: false,
          plan,
          resolvedProjectConfig: finalResolvedConfig,
          retained: false,
          discardedFiles: written.length,
        };
      }
      options.logger.info("Installation and verification complete");
    } else {
      options.logger.info(
        "Skipping install, format, and verification because --no-install was used. Run `bun run install:bootstrap` in the fresh project before any other dependency-backed script.",
      );
    }

    const preparedContent = new Map<string, string>();
    for (const file of plan.files) {
      const content = await dependencies.readFile(
        join(candidate.root, ...file.physicalPath.split("/")),
        "utf8",
      );
      if (!noInstall && content !== file.content) {
        throw new GenerationError(
          `Installed formatter output diverged from the canonical generation plan at ${file.physicalPath}`,
          { path: file.physicalPath },
        );
      }
      preparedContent.set(file.physicalPath, content);
    }

    if (candidate.mergeIntoExisting) {
      // `init --force` must not let package-manager lifecycle scripts, formatters,
      // or verification commands traverse unrelated user files. All such tools
      // ran in the private candidate. Only the exact generated paths are now
      // copied through a fresh transaction into the locked destination, after
      // revalidating the reviewed destination bytes. The transaction stays open
      // until materialized secrets join it, so one rollback boundary covers
      // both the placeholders and the values that replace them.
      await assertMergeDestinationUnchanged(
        projectRoot,
        plan,
        mergeBaselines ?? new Map(),
        dependencies,
      );
      effectRoot = projectRoot;
      effectTx = dependencies.createTransaction(projectRoot);
      mergeContents = new Map();
      const mergedContent = (file: GenerationPlan["files"][number]): string => {
        const baseline = mergeBaselines?.get(file.physicalPath) ?? null;
        const planned = preparedContent.get(file.physicalPath) ?? file.content;
        return isLocalEnvironmentPath(file.physicalPath)
          ? mergeSeedOnceEnvironment(baseline, planned)
          : planned;
      };
      // Commit the desired config first. If the process dies while the rest of
      // the merge is applied, the tree is then detectably "V1 state + V2
      // config" instead of a silently half-merged project that sync accepts.
      const configFile = plan.files.find((file) => file.physicalPath === PROJECT_CONFIG_FILE);
      if (configFile) {
        const content = mergedContent(configFile);
        await effectTx.writeIfUnchanged(
          configFile.physicalPath,
          content,
          mergeBaselines?.get(configFile.physicalPath) ?? null,
        );
        mergeContents.set(configFile.physicalPath, content);
      }
      for (const file of plan.files) {
        if (file === configFile) continue;
        const content = mergedContent(file);
        // writeIfUnchanged re-checks the reviewed baseline at staging and again
        // at commit; a plain write could adopt bytes that changed in between.
        await effectTx.writeIfUnchanged(
          file.physicalPath,
          content,
          mergeBaselines?.get(file.physicalPath) ?? null,
        );
        mergeContents.set(file.physicalPath, content);
      }
    }

    const selfIssued = plan.secrets.filter(
      (operation): operation is SelfIssuedSecretOperation =>
        operation.kind === "generate-self-issued",
    );
    finalizationStarted = true;
    if (selfIssued.length > 0) {
      const materializationTx = candidate.mergeIntoExisting
        ? effectTx
        : dependencies.createTransaction(effectRoot);
      if (!candidate.mergeIntoExisting) finalizationTx = materializationTx;
      try {
        await dependencies
          .createSecretMaterializer(effectRoot, materializationTx)
          .materialize(selfIssued);
      } catch (error) {
        if (error instanceof FsRollbackError || error instanceof InstallerRollbackError) {
          throw error;
        }
        throw new GenerationError(
          `Secret materialization failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            references: selfIssued.map(({ reference }) => reference),
            cause: error instanceof Error ? error.message : String(error),
          },
        );
      }
      // The merge transaction is committed below together with its planned
      // files; a standalone materialization transaction commits here.
      if (!candidate.mergeIntoExisting) await materializationTx.commit();
    }

    if (candidate.mergeIntoExisting) {
      // Persist state in the same transaction as the merged files and their
      // materialized secrets. FsTransaction applies staged writes in order and
      // state is staged last, so a crash leaves either the old state with a
      // recoverable prefix of planned bytes, or a complete merge whose state
      // already matches. Two separate commits left plan bytes with old state
      // hashes and made the documented retry look like a user edit.
      const staged = effectTx.getStagedContents();
      const finalContent = (path: string, fallback: string): string =>
        staged.get(path) ?? mergeContents?.get(path) ?? fallback;
      const checksums: ChecksumEntry[] = [];
      for (const file of plan.files) {
        const content = finalContent(file.physicalPath, file.content);
        if (isDriftTracked(file.physicalPath)) {
          checksums.push(relativeChecksum(effectRoot, file.physicalPath, content));
        }
      }
      const existingState = await dependencies.loadState(effectRoot);
      validateStateCompatibility(existingState, compatibilityConfig);
      await dependencies.stageState(
        effectTx,
        effectRoot,
        compatibilityConfig,
        checksums,
        discoverModules(plan, resolvedConfig.mode),
        discoverProcedures(plan, resolvedConfig.mode),
        {
          desiredConfig: canonicalDesiredProjectConfig(finalDesiredConfig),
          resolvedConfig: finalResolvedConfig,
          managedFiles: plan.files.map((file) =>
            createManagedFileStateFromPlan(file, finalContent(file.physicalPath, file.content)),
          ),
          generationPlan: createGenerationPlanState(plan),
          acceptConfigChanges: true,
          desiredConfigAlreadyWritten: true,
          ...(existingState ? { existingState } : {}),
          // Writing the V2 desired config while keeping legacy V1 state would
          // leave a half-migrated project. Preserve every V1 record, then let
          // this same transaction publish a coherent V2 state.
          ...(existingState?.sourceVersion === 1
            ? { migrateV1: true, replaceFiles: existingState.files }
            : {}),
          ...pendingOperationForAcceptedConfig(existingState, finalResolvedConfig.configHash),
        },
      );
      written = (await effectTx.commit()).written;
      if (!noInstall) {
        options.logger.warn(
          "Dependencies were installed and verified in an isolated candidate so existing user files were not exposed to lifecycle scripts. The candidate lock cannot attest unrelated destination files; run `bun run install:bootstrap` in the initialized project before any other dependency-backed script.",
        );
      }
    }

    if (selfIssued.length > 0) {
      const localSecretFiles = [
        ...new Set(
          selfIssued.flatMap((operation) =>
            operation.destinations.map(({ physicalPath }) => physicalPath),
          ),
        ),
      ].sort();
      options.logger.warn(
        `${localSecretFiles.join(", ")} ${localSecretFiles.length === 1 ? "was" : "were"} generated with local development secrets and must not be committed. The paths are already gitignored.`,
      );
    }

    if (!candidate.mergeIntoExisting) {
      const actualContent = new Map<string, string>();
      const checksums: ChecksumEntry[] = [];
      for (const file of plan.files) {
        const content = await dependencies.readFile(
          join(effectRoot, ...file.physicalPath.split("/")),
          "utf8",
        );
        actualContent.set(file.physicalPath, content);
        if (isDriftTracked(file.physicalPath)) {
          checksums.push(relativeChecksum(effectRoot, file.physicalPath, content));
        }
      }

      const existingState = await dependencies.loadState(effectRoot);
      validateStateCompatibility(existingState, compatibilityConfig);
      await dependencies.saveState(
        effectRoot,
        compatibilityConfig,
        checksums,
        discoverModules(plan, resolvedConfig.mode),
        discoverProcedures(plan, resolvedConfig.mode),
        {
          desiredConfig: canonicalDesiredProjectConfig(finalDesiredConfig),
          resolvedConfig: finalResolvedConfig,
          managedFiles: plan.files.map((file) =>
            createManagedFileStateFromPlan(
              file,
              actualContent.get(file.physicalPath) ?? file.content,
            ),
          ),
          generationPlan: createGenerationPlanState(plan),
          acceptConfigChanges: true,
          desiredConfigAlreadyWritten: true,
          ...pendingOperationForAcceptedConfig(existingState, finalResolvedConfig.configHash),
        },
      );
    }
    if (nativeLifecycle?.active) {
      await nativeLifecycle.complete(
        plan,
        await dependencies.readFile(join(effectRoot, ".ghostinit/state.json"), "utf8"),
      );
    }

    if (candidate.publish) {
      // New projects are built, installed, verified, secret-materialized, and
      // state-finalized in a private same-volume sibling. The completed tree is
      // the only state ever published at the requested destination.
      try {
        await safeRelease();
      } catch (error) {
        // A lock-release failure must not discard a completed candidate; the
        // stale lock is recoverable and publishing is still safe for us.
        options.logger.warn(
          `Project lock release failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      if (await pathExists(projectRoot)) {
        throw new ConflictError(`Target directory appeared during generation: ${projectRoot}`);
      }
      await rename(candidate.root, projectRoot);
    } else if (candidate.isPrivate) {
      await discardPrivateCandidate(candidate.root, true);
    }

    return {
      filesWritten: written.length,
      installFailed: false,
      isDryRun: false,
      plan,
      resolvedProjectConfig: finalResolvedConfig,
      retained: true,
    };
  } catch (error) {
    if (
      error instanceof InstallerProcessTreeError &&
      !(error instanceof InstallerContainmentUnavailableError)
    ) {
      retainLease = true;
      await nativeLifecycle?.preserveUnverifiedProcess().catch(() => undefined);
      options.logger.error(
        `Installer process-tree shutdown could not be verified. Rollback was intentionally withheld to prevent a surviving descendant from writing after cleanup. Preserved working directory: ${candidate.root}`,
      );
      throw error;
    }
    if (error instanceof InstallerNativeRecoveryError) {
      options.logger.error(error.message);
      throw error;
    }
    // Once native installation was attempted, every verified failure keeps the
    // live tree intact, including failures from secret/state transactions.
    await nativeLifecycle?.preserveAfterNativeStart(finalizationStarted, error);
    if (error instanceof InstallerContainmentUnavailableError) {
      options.logger.error(
        "Installer lifecycle containment is unavailable. No lifecycle command was started, so normal rollback remains safe.",
      );
    }
    if (error instanceof InstallerRollbackError) {
      options.logger.error(error.message);
      await safeRelease().catch(() => undefined);
      throw error;
    }
    if (error instanceof FsRollbackError) {
      options.logger.error(error.message);
      await safeRelease().catch(() => undefined);
      throw error;
    }
    // Reverse commit order: materialized secrets, then security repairs, then
    // the merge/candidate transactions. A private candidate is discarded after
    // its finalization transaction is undone, never instead of it.
    const rollbackTargets = [
      ...(finalizationTx ? [finalizationTx] : []),
      ...(candidate.isPrivate ? [] : [...securityTransactions].reverse()),
      ...(effectTx !== candidateTx ? [effectTx] : []),
      ...(candidate.isPrivate ? [] : [candidateTx]),
    ];
    try {
      if (!candidate.isPrivate) {
        await nativeLifecycle?.preserveAfterNativeStart(finalizationStarted, error);
      }
      await rollbackTransactions(error, rollbackTargets);
    } catch (rollbackError) {
      options.logger.error(
        rollbackError instanceof Error ? rollbackError.message : String(rollbackError),
      );
      await safeRelease().catch(() => undefined);
      throw rollbackError;
    }
    await safeRelease().catch(() => undefined);
    try {
      await discardPrivateCandidate(candidate.root, candidate.isPrivate);
    } catch (cleanupError) {
      throw new InstallerRollbackError(error, [cleanupError]);
    }
    throw error;
  } finally {
    try {
      await safeRelease();
    } catch (error) {
      // The candidate may already be committed or published. A stale lock is
      // recoverable on the next run, so it must not turn a completed create
      // into a failure.
      options.logger.warn(
        `Project lock release failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    // The sibling gate is an empty directory created only to serialize an
    // absent destination. Leaving it behind litters every successful create.
    if (candidate.publish) await removeEmptyLockRoot(lockRoot);
  }
}
