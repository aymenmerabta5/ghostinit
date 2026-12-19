/**
 * Interactive CLI helper — TTY detection and flag parsing for create command.
 *
 * Implements:
 * - isInteractiveMode(opts): bool if TTY and not json/yes/ci
 * - parseCreateArgs(flags): handles mode, billing (comma/repeat/both/none), features, database
 * - Project name validation regex and helpers
 */

import {
  parseBillingInput,
  parseFeaturesInput,
  parseDatabaseInput,
  parseFrameworkInput,
  parseModeInput,
  parseAppsInput,
  parsePresetInput,
  parseCacheInput,
  parseDeployInput,
  parseStackInput,
  parseFeatureFlagsInput,
  type ProjectMode,
  type BillingProviderName,
  type FeatureName,
  type DatabaseProvider,
  type FrameworkName,
  type AppName,
  type PresetName,
  type CacheProvider,
  type DeployTarget,
  type FeatureFlagProvider,
} from "./addons.js";
import { VALID_NAME_RE, validateArtifactName } from "./reserved.js";

export const PROJECT_NAME_RE = VALID_NAME_RE;
export const PROJECT_NAME_MESSAGE =
  "Use lowercase letters, numbers, and hyphens, starting with a letter (for example, my-app)";

export interface InteractiveModeOptions {
  json?: boolean;
  yes?: boolean;
  ci?: boolean;
  isTTY?: boolean;
}

/**
 * Returns true only when running in a TTY and not in machine-readable / non-interactive modes.
 *
 * TTY detection uses process.stdout.isTTY / stdin.isTTY from caller.
 * json, yes, ci all disable interactive prompts (like create-t3-app --noTty / CI detection).
 */
export function isInteractiveMode(opts: InteractiveModeOptions): boolean {
  if (opts.json) return false;
  if (opts.yes) return false;
  if (opts.ci) return false;
  if (!opts.isTTY) return false;
  return true;
}

export interface CreateFlagBag {
  mode?: string | string[];
  billing?: string | string[];
  features?: string | string[];
  database?: string | string[];
  framework?: string | string[];
  apps?: string | string[];
  preset?: string | string[];
  cache?: string | string[];
  deploy?: string | string[];
  stack?: string | string[];
  "with-auth"?: boolean;
  "with-api"?: boolean;
  "with-email"?: boolean;
  "with-analytics"?: boolean;
  "with-cache"?: boolean;
  "with-agent"?: boolean;
  /** @deprecated V1 alias for --with-agent. */
  "with-eve"?: boolean;
  "with-i18n"?: boolean;
  "with-pdf"?: boolean;
  "with-messaging"?: boolean;
  "with-storage"?: boolean;
  "with-notifications"?: boolean;
  "feature-flags"?: string | string[];
  "with-jobs"?: boolean;
}

export interface ParsedCreateArgs {
  mode: ProjectMode;
  billing: BillingProviderName[];
  features: FeatureName[];
  database: DatabaseProvider;
  framework: FrameworkName;
  apps: AppName[];
  preset: PresetName | undefined;
  cache: CacheProvider;
  deploy: DeployTarget;
  stack: string | undefined;
  withAuth: boolean | undefined;
  withApi: boolean | undefined;
  withEmail: boolean | undefined;
  withAnalytics: boolean | undefined;
  withCache: boolean | undefined;
  withAgent: boolean | undefined;
  withI18n: boolean | undefined;
  withPdf: boolean | undefined;
  withMessaging: boolean | undefined;
  withStorage: boolean | undefined;
  withNotifications: boolean | undefined;
  featureFlags: FeatureFlagProvider;
  withJobs: boolean | undefined;
}

function lastOrUndefined(value?: string | string[]): string | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    if (value.length === 0) return undefined;
    return value[value.length - 1];
  }
  return value;
}

function combineToSingleString(value?: string | string[]): string {
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.join(",");
  return value;
}

/**
 * Parse create flags handling:
 * - mode: monorepo|single (single value, last wins)
 * - billing: comma-separated or repeat (--billing stripe --billing chargily), special both/none, deduped
 * - features: comma-separated
 * - database: postgres|convex|none (single value, last wins)
 * - framework: nextjs|tanstack-start (single value, last wins)
 * - apps: web,mobile|both|all (comma-separated, repeatable)
 * - preset: saas|frontend|custom (single value, last wins)
 * - cache: redis|none (single value, last wins)
 * - stack: nextjs|tanstack-start|expo|both (single value)
 */
export function parseCreateArgs(
  flags: Record<string, string | string[] | boolean | undefined> | CreateFlagBag,
): ParsedCreateArgs {
  const bag = flags as CreateFlagBag;

  const modeRaw = lastOrUndefined(bag.mode);
  const databaseRaw = lastOrUndefined(bag.database);
  const frameworkRaw = lastOrUndefined(bag.framework);
  const presetRaw = lastOrUndefined(bag.preset);
  const cacheRaw = lastOrUndefined(bag.cache);
  const deployRaw = lastOrUndefined(bag.deploy);
  const stackRaw = lastOrUndefined(bag.stack);
  const featureFlagsRaw = lastOrUndefined(bag["feature-flags"]);

  const billingCombined = combineToSingleString(bag.billing);
  const featuresCombined = combineToSingleString(bag.features);
  const appsCombined = combineToSingleString(bag.apps);

  const mode = parseModeInput(modeRaw);
  const billing = parseBillingInput(billingCombined);
  const features = parseFeaturesInput(featuresCombined);
  let database = parseDatabaseInput(databaseRaw);
  let framework = parseFrameworkInput(frameworkRaw);
  let apps = parseAppsInput(appsCombined);
  const preset = parsePresetInput(presetRaw);
  let cache = parseCacheInput(cacheRaw);
  const deploy = parseDeployInput(deployRaw);
  const featureFlags = parseFeatureFlagsInput(featureFlagsRaw);

  // with-* booleans override cache + handle --features alias for agent/i18n (backward compat)
  let withAuth = bag["with-auth"] as boolean | undefined;
  let withApi = bag["with-api"] as boolean | undefined;
  let withEmail = bag["with-email"] as boolean | undefined;
  let withAnalytics = bag["with-analytics"] as boolean | undefined;
  const withCacheFlag = bag["with-cache"] as boolean | undefined;
  let withAgent = bag["with-agent"] === true || bag["with-eve"] === true ? true : bag["with-agent"];
  let withI18n = bag["with-i18n"] as boolean | undefined;
  const withPdf = bag["with-pdf"] as boolean | undefined;
  const withMessaging = bag["with-messaging"] as boolean | undefined;
  const withStorage = bag["with-storage"] as boolean | undefined;
  const withNotifications = bag["with-notifications"] as boolean | undefined;
  const withJobs = bag["with-jobs"] as boolean | undefined;
  if (withCacheFlag) cache = "redis";
  // --features agent/i18n is alias for --with-agent/--with-i18n (unified addons)
  if (features.includes("agent" as never) && withAgent === undefined) withAgent = true;
  if (features.includes("i18n" as never) && withI18n === undefined) withI18n = true;

  // stack helper overrides framework+apps (for frontend shorthand)
  if (stackRaw) {
    const stackParsed = parseStackInput(stackRaw);
    if (stackParsed) {
      framework = stackParsed.framework;
      apps = stackParsed.apps;
    }
  }

  // preset frontend forces database none if not explicitly set (unless --with-auth without db will error later)
  // preserve explicit database if user passed --database flag, else let presetDefaults handle via build map
  // For parse stage we keep parsed database; preset handling for saas/frontend done in buildAddonInstallerMap

  return {
    mode,
    billing,
    features,
    database,
    framework,
    apps,
    preset,
    cache,
    deploy,
    stack: stackRaw,
    withAuth,
    withApi,
    withEmail,
    withAnalytics,
    withCache: withCacheFlag,
    withAgent,
    withI18n,
    withPdf,
    withMessaging,
    withStorage,
    withNotifications,
    featureFlags,
    withJobs,
  };
}

/**
 * Normalize billing multiselect result from @clack/prompts.
 * Handles the special "none" option: a checkbox UI lets an operator leave
 * "none" ticked next to providers, so it is dropped whenever a provider is
 * selected (and by itself means []). The remaining tokens still go through the
 * strict parser: duplicate or mutually exclusive providers are rejected, and
 * the CLI's raw `--billing none,stripe` input stays invalid.
 */
export function normalizeBillingSelection(selection: string[]): BillingProviderName[] {
  if (!selection || selection.length === 0) return [];
  const lower = selection
    .map((s) => s.trim().toLowerCase())
    .filter((token) => token.length > 0 && token !== "none");
  if (lower.length === 0) return [];
  return parseBillingInput(lower.join(","));
}

export function normalizeFeaturesSelection(selection: string[]): FeatureName[] {
  if (!selection || selection.length === 0) return [];
  const input = selection.join(",");
  return parseFeaturesInput(input);
}

export function normalizeAppsSelection(selection: string[]): AppName[] {
  if (!selection || selection.length === 0) return ["web"];
  const lower = selection.map((s) => s.trim().toLowerCase());
  if (lower.includes("none")) return [];
  const input = lower.join(",");
  return parseAppsInput(input);
}

export function validateProjectName(
  name: string,
): { valid: true } | { valid: false; reason: string } {
  if (!name || name.trim().length === 0) {
    return { valid: false, reason: "Project name is required" };
  }
  const result = validateArtifactName(name, "project name");
  if (!result.valid) {
    // validateArtifactName already names the subject; keep the prompt sentence short.
    return { valid: false, reason: result.reason.replace(/^project name:\s*/, "") };
  }
  return { valid: true };
}
