// @allow-long 869: addon registry consolidates all capability axes and compatibility parsing as the host/generated SSOT
/**
 * Addon registry for the CLI and legacy render config.
 * Billing permits one global provider (Stripe/Paddle/Polar), optional Chargily,
 * and optional manual receipt payments. The domain owns this selection policy.
 */

import { ValidationError } from "./errors.js";
import {
  BILLING_SELECTION_MESSAGE,
  billingSelectionError,
} from "../domain/project/billing-selection.js";
import {
  BILLING_PROVIDERS,
  PRESETS,
  CACHE_PROVIDERS,
  type BillingProviderName as BillingProviderNameFromConstants,
  type PresetName as PresetNameFromConstants,
  type CacheProvider as CacheProviderFromConstants,
} from "./constants.js";

// Re-export canonical billing constants from constants.ts (single source) for compat — values
export {
  BILLING_PROVIDERS,
  BILLING_PROVIDERS as billingProviders,
  ALL_BILLING_PROVIDERS,
  PRESETS,
  CACHE_PROVIDERS,
} from "./constants.js";
// Re-export types for external consumers
export type { BillingProviderName, PresetName, CacheProvider } from "./constants.js";

// Local type alias for internal use – canonical type from constants
type BillingProviderName = BillingProviderNameFromConstants;
type PresetName = PresetNameFromConstants;
type CacheProvider = CacheProviderFromConstants;

export const availableModes = ["monorepo", "single"] as const;
export type ProjectMode = (typeof availableModes)[number];

export const availableFrameworks = ["nextjs", "tanstack-start"] as const;
export type FrameworkName = (typeof availableFrameworks)[number];

export const availableApps = ["web", "mobile", "desktop"] as const;
export type AppName = (typeof availableApps)[number];

export const availableFeatures = ["agent", "i18n"] as const;
export type FeatureName = (typeof availableFeatures)[number];

export const availableFeatureFlagProviders = ["posthog", "none"] as const;
export type FeatureFlagProvider = (typeof availableFeatureFlagProviders)[number];

export const availableDatabases = ["postgres", "convex", "none"] as const;
export type DatabaseProvider = (typeof availableDatabases)[number];

export const availablePresets = PRESETS;
export const availableCacheProviders = CACHE_PROVIDERS;

export const availableDeployTargets = ["vercel", "fly", "docker", "cloudflare", "none"] as const;
export type DeployTarget = (typeof availableDeployTargets)[number];

export const availableStacks = ["nextjs", "tanstack-start", "expo", "both"] as const;
export type StackName = (typeof availableStacks)[number];

export const coreAddons = ["lint", "format", "t3env", "ui", "tanstack", "zod"] as const;
export type CoreAddon = (typeof coreAddons)[number];

export const saasAddons = ["auth", "database", "api", "services", "email", "analytics"] as const;
export type SaasAddon = (typeof saasAddons)[number];

export const optionalAddons = [
  "auth",
  "api",
  "email",
  "analytics",
  "cache",
  "i18n",
  "agent",
  "pdf",
  "messaging",
  "storage",
  "notifications",
  "featureFlags",
  "jobs",
  "posthog",
] as const;
export type OptionalAddon = (typeof optionalAddons)[number];

export const defaultAddons = [...coreAddons, ...saasAddons] as const;
export type DefaultAddon = (typeof defaultAddons)[number];
export type DatabaseAddonKey = `database:${DatabaseProvider}`;

// Preset defaults — what each preset implies when no explicit overrides
export const presetDefaults: Record<
  PresetName,
  {
    auth: boolean;
    api: boolean;
    email: boolean;
    analytics: boolean;
    cache: CacheProvider;
    database: DatabaseProvider;
    agent: boolean;
    i18n: boolean;
    pdf: boolean;
    messaging: boolean;
    storage: boolean;
    notifications: boolean;
    featureFlags: FeatureFlagProvider;
    jobs: boolean;
  }
> = {
  saas: {
    auth: true,
    api: true,
    email: true,
    analytics: true,
    cache: "none",
    database: "postgres",
    agent: false,
    i18n: false,
    pdf: false,
    messaging: false,
    storage: false,
    notifications: false,
    featureFlags: "none",
    jobs: false,
  },
  frontend: {
    auth: false,
    api: false,
    email: false,
    analytics: false,
    cache: "none",
    database: "none",
    agent: false,
    i18n: false,
    pdf: false,
    messaging: false,
    storage: false,
    notifications: false,
    featureFlags: "none",
    jobs: false,
  },
  custom: {
    auth: false,
    api: false,
    email: false,
    analytics: false,
    cache: "none",
    database: "none",
    agent: false,
    i18n: false,
    pdf: false,
    messaging: false,
    storage: false,
    notifications: false,
    featureFlags: "none",
    jobs: false,
  },
};

export type AddonKey =
  | DefaultAddon
  | BillingProviderName
  | FeatureName
  | FeatureFlagProvider
  | DatabaseProvider
  | DatabaseAddonKey
  | ProjectMode
  | FrameworkName
  | AppName
  | PresetName
  | CacheProvider
  | DeployTarget
  | OptionalAddon;

export interface AddonInstaller {
  inUse: boolean;
}

export type AddonInstallerMap = Record<AddonKey, AddonInstaller> & Record<string, AddonInstaller>;

/* ------------------------------------------------------------------ */
/* Billing parsing                                                    */
/* ------------------------------------------------------------------ */

/**
 * Parse billing flags with case folding and the shared selection policy.
 * `both` remains the Stripe + Chargily compatibility alias. `all` is invalid because
 * global providers are mutually exclusive. `none` is exclusive: it selects no billing
 * and cannot be combined with a provider. Duplicate providers are rejected exactly as
 * persisted config rejects them instead of being silently collapsed. Partial unknown
 * tokens retain the existing forward-compatible behavior; fully unknown input fails closed.
 */
export function parseBillingInput(input?: string): BillingProviderName[] {
  if (!input) return [];
  const trimmedInput = input.trim();
  if (trimmedInput === "") return [];
  const normalized = trimmedInput.toLowerCase();
  if (normalized === "none") return [];
  if (normalized === "all")
    throw new ValidationError(`--billing all is not supported. ${BILLING_SELECTION_MESSAGE}`);
  if (normalized === "both") return ["stripe", "chargily"];

  const parts = normalized.split(/[,\s]+/).filter(Boolean);
  const result: BillingProviderName[] = [];
  let selectedNone = false;

  for (const part of parts) {
    const p = part.trim().toLowerCase();
    if (p === "") continue;
    if (p === "none") {
      selectedNone = true;
      continue;
    }
    if (p === "all")
      throw new ValidationError(`--billing all is not supported. ${BILLING_SELECTION_MESSAGE}`);
    if (p === "both") {
      result.push("stripe", "chargily");
      continue;
    }
    if ((BILLING_PROVIDERS as readonly string[]).includes(p)) {
      result.push(p as BillingProviderName);
    }
    // Unknown tokens are intentionally ignored here for partial matches,
    // but fully-unknown input will be rejected after the loop (see below).
  }

  if (selectedNone && result.length > 0) {
    throw new ValidationError(
      `--billing none cannot be combined with billing providers. ${BILLING_SELECTION_MESSAGE}`,
    );
  }
  if (selectedNone) return [];

  if (result.length === 0) {
    // Fully unknown like "foobar" or "foo,bar" must throw ValidationError.
    const hasMeaningfulToken = parts.some((p) => p !== "");
    if (hasMeaningfulToken) {
      throw new ValidationError(
        `Invalid --billing value: ${input}. Allowed: ${BILLING_PROVIDERS.join(", ")}, both, none`,
      );
    }
  }

  const selectionError = billingSelectionError(result);
  if (selectionError !== undefined) throw new ValidationError(selectionError);

  return result;
}

/* ------------------------------------------------------------------ */
/* Features parsing                                                   */
/* ------------------------------------------------------------------ */

/**
 * Parse features input:
 * - "none"/""/undefined -> []
 * - comma-separated, case-insensitive, deduped, trimmed
 *   e.g. "agent,i18n" => ["agent","i18n"]
 *        "agent, agent , EVE" => ["agent"]
 *
 * Unknown tokens are ignored when at least one known token exists
 * (forward-compatibility: "agent,unknown" => ["agent"]).
 * If input is non-empty and result would be empty and contains no explicit
 * "none", we throw ValidationError to avoid silent fallback for fully
 * unknown feature (mirror parseBillingInput logic).
 * Deterministic, no side effects.
 */
export function parseFeaturesInput(input?: string): FeatureName[] {
  if (!input) return [];
  const trimmedInput = input.trim();
  if (trimmedInput === "") return [];
  const normalized = trimmedInput.toLowerCase();
  if (normalized === "none") return [];

  const parts = normalized.split(/[,\s]+/).filter(Boolean);
  const result: FeatureName[] = [];

  for (const raw of parts) {
    const p = raw.trim().toLowerCase();
    if (p === "" || p === "none") continue;
    const normalizedFeature = p === "eve" ? "agent" : p;
    if ((availableFeatures as readonly string[]).includes(normalizedFeature)) {
      const typed = normalizedFeature as FeatureName;
      if (!result.includes(typed)) result.push(typed);
    }
    // Unknown tokens intentionally ignored for partial matches,
    // but fully-unknown input will be rejected after the loop.
  }

  if (result.length === 0) {
    const hasExplicitNone = parts.includes("none");
    const hasMeaningfulToken = parts.some((p) => p !== "" && p !== "none");
    if (hasMeaningfulToken && !hasExplicitNone) {
      throw new ValidationError(
        `Invalid --features value: ${input}. Allowed: ${availableFeatures.join(", ")}, none`,
      );
    }
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Database parsing                                                   */
/* ------------------------------------------------------------------ */

/**
 * Parse mode input:
 * - undefined / "" / whitespace -> "monorepo" default
 * - case-insensitive, trimmed
 * - valid values: monorepo, single
 * - invalid -> throws ValidationError (P0 fix: no silent fallback)
 */
export function parseModeInput(input?: string): ProjectMode {
  if (!input) return "monorepo";
  const trimmed = input.trim();
  if (trimmed === "") return "monorepo";
  const normalized = trimmed.toLowerCase();
  if ((availableModes as readonly string[]).includes(normalized)) {
    return normalized as ProjectMode;
  }
  throw new ValidationError(
    `Invalid --mode value: ${input}. Allowed: ${availableModes.join(", ")}`,
  );
}

/**
 * Parse framework input:
 * - undefined / "" / whitespace -> "nextjs" default
 * - case-insensitive, trimmed
 * - valid values: nextjs, tanstack-start
 * - invalid -> throws ValidationError
 */
export function parseFrameworkInput(input?: string): FrameworkName {
  if (!input) return "nextjs";
  const trimmed = input.trim();
  if (trimmed === "") return "nextjs";
  const normalized = trimmed.toLowerCase();
  if ((availableFrameworks as readonly string[]).includes(normalized)) {
    return normalized as FrameworkName;
  }
  throw new ValidationError(
    `Invalid --framework value: ${input}. Allowed: ${availableFrameworks.join(", ")}`,
  );
}

/**
 * Parse database input:
 * - undefined / "" / whitespace -> "postgres" default
 * - case-insensitive, trimmed
 * - valid values: postgres, convex, none
 * - invalid -> throws ValidationError (P0 fix: no silent fallback)
 */
export function parseDatabaseInput(input?: string): DatabaseProvider {
  if (!input) return "postgres";
  const trimmed = input.trim();
  if (trimmed === "") return "postgres";
  const normalized = trimmed.toLowerCase();
  if ((availableDatabases as readonly string[]).includes(normalized)) {
    return normalized as DatabaseProvider;
  }
  throw new ValidationError(
    `Invalid --database value: ${input}. Allowed: ${availableDatabases.join(", ")}`,
  );
}

/* ------------------------------------------------------------------ */
/* Apps parsing                                                       */
/* ------------------------------------------------------------------ */

/**
 * Parse apps input:
 * - undefined / "" / whitespace -> ["web"] default (backward compat)
 * - "none" -> [] (let isValidAddonCombo report missing app)
 * - "all" -> ["web","mobile","desktop"], "both" -> ["web","mobile"] (compat)
 * - comma/whitespace separated, case-insensitive, deduped
 *   e.g. "web" => ["web"], "mobile" => ["mobile"], "desktop" => ["desktop"]
 *        "web,mobile" / "both" => ["web","mobile"], "all" => ["web","mobile","desktop"]
 * - Unknown tokens ignored when at least one known exists (forward-compat)
 * - Fully unknown non-empty (no explicit none) throws ValidationError
 */
export function parseAppsInput(input?: string): AppName[] {
  if (!input) return ["web"];
  const trimmedInput = input.trim();
  if (trimmedInput === "") return ["web"];
  const normalized = trimmedInput.toLowerCase();
  if (normalized === "none") return [];

  const parts = normalized.split(/[,\s]+/).filter(Boolean);
  // Unlike billing/features, apps does NOT allow partial-unknown for
  // forward-compat (see AGENTS.md). Silently dropping an unknown token meant
  // `--apps web,totally-not-real` exited 0 and quietly built a web-only project.
  // Validate every token before expanding `all`/`both`: otherwise "garbage,all"
  // returned early and never reported the unknown token.
  const unknown: string[] = [];
  for (const raw of parts) {
    const p = raw.trim().toLowerCase();
    if (p === "" || p === "none" || p === "all" || p === "both") continue;
    if (!(availableApps as readonly string[]).includes(p)) unknown.push(raw);
  }
  if (unknown.length > 0) {
    throw new ValidationError(
      `Invalid --apps value: ${unknown.join(", ")}. Allowed: ${availableApps.join(", ")}, both, all`,
    );
  }

  // Expand aliases token by token instead of returning early: `both,desktop`
  // must keep the explicit desktop target, not silently drop it.
  const result: AppName[] = [];
  const include = (value: string): void => {
    if (!(availableApps as readonly string[]).includes(value)) return;
    const typed = value as AppName;
    if (!result.includes(typed)) result.push(typed);
  };
  for (const raw of parts) {
    const p = raw.trim().toLowerCase();
    if (p === "" || p === "none") continue;
    if (p === "all") {
      for (const app of availableApps) include(app);
      continue;
    }
    if (p === "both") {
      include("web");
      include("mobile");
      continue;
    }
    include(p);
  }
  if (result.length === 0) {
    const hasExplicitNone = parts.includes("none");
    const hasMeaningful = parts.some((t) => t !== "" && t !== "none");
    if (hasMeaningful && !hasExplicitNone) {
      throw new ValidationError(
        `Invalid --apps value: ${input}. Allowed: ${availableApps.join(", ")}, both, all`,
      );
    }
  }
  return result;
}

/**
 * Parse preset input:
 * - undefined / "" / whitespace -> undefined (caller decides default, saas for --yes, frontend for explicit)
 * - case-insensitive, trimmed
 * - valid values: saas, frontend, custom
 * - invalid -> throws ValidationError
 */
export function parsePresetInput(input?: string): PresetName | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (trimmed === "") return undefined;
  const normalized = trimmed.toLowerCase();
  if ((availablePresets as readonly string[]).includes(normalized)) {
    return normalized as PresetName;
  }
  throw new ValidationError(
    `Invalid --preset value: ${input}. Allowed: ${availablePresets.join(", ")}`,
  );
}

/**
 * Parse cache input:
 * - undefined / "" / whitespace -> "none" default
 * - "redis" / "upstash" -> "redis" (alias)
 * - "none" -> "none"
 * - invalid -> throws ValidationError
 */
export function parseCacheInput(input?: string): CacheProvider {
  if (!input) return "none";
  const trimmed = input.trim();
  if (trimmed === "") return "none";
  const normalized = trimmed.toLowerCase();
  if (normalized === "none") return "none";
  if (normalized === "redis" || normalized === "upstash" || normalized === "upstash-redis")
    return "redis";
  throw new ValidationError(
    `Invalid --cache value: ${input}. Allowed: ${availableCacheProviders.join(", ")} (redis = Upstash)`,
  );
}

export function parseFeatureFlagsInput(input?: string): FeatureFlagProvider {
  if (!input || input.trim() === "") return "none";
  const normalized = input.trim().toLowerCase();
  if (normalized === "none" || normalized === "false" || normalized === "off") return "none";
  if (normalized === "posthog") return "posthog";
  throw new ValidationError(
    `Invalid --feature-flags value: ${input}. Allowed: ${availableFeatureFlagProviders.join(", ")}`,
  );
}

/**
 * Parse deploy input:
 * - undefined / "" / whitespace -> "none" default
 * - case-insensitive, trimmed
 * - valid values: vercel, fly, docker, cloudflare, none
 * - invalid -> throws ValidationError
 */
export function parseDeployInput(input?: string): DeployTarget {
  if (!input) return "none";
  const trimmed = input.trim();
  if (trimmed === "") return "none";
  const normalized = trimmed.toLowerCase();
  if ((availableDeployTargets as readonly string[]).includes(normalized)) {
    return normalized as DeployTarget;
  }
  throw new ValidationError(
    `Invalid --deploy value: ${input}. Allowed: ${availableDeployTargets.join(", ")}`,
  );
}

/**
 * Parse stack input (frontend preset helper):
 * - nextjs -> { framework: nextjs, apps: [web] }
 * - tanstack-start -> { framework: tanstack-start, apps: [web] }
 * - expo -> { framework: nextjs, apps: [mobile] }
 * - both -> { framework: nextjs, apps: [web,mobile] }
 */
export function parseStackInput(
  input?: string,
): { framework: FrameworkName; apps: AppName[] } | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (trimmed === "") return undefined;
  const normalized = trimmed.toLowerCase();
  if (normalized === "nextjs") return { framework: "nextjs", apps: ["web"] };
  if (normalized === "tanstack-start" || normalized === "tanstack")
    return { framework: "tanstack-start", apps: ["web"] };
  if (normalized === "expo" || normalized === "mobile")
    return { framework: "nextjs", apps: ["mobile"] };
  if (normalized === "both" || normalized === "web+mobile" || normalized === "all")
    return { framework: "nextjs", apps: ["web", "mobile"] };
  throw new ValidationError(
    `Invalid stack value: ${input}. Allowed: nextjs, tanstack-start, expo, both`,
  );
}

/* ------------------------------------------------------------------ */
/* Compatibility validation                                           */
/* ------------------------------------------------------------------ */

export function isValidAddonCombo(options: {
  billing: BillingProviderName[];
  database: DatabaseProvider;
  mode: ProjectMode;
  framework?: FrameworkName;
  apps?: AppName[];
  preset?: PresetName;
  cache?: CacheProvider;
  hasAuth?: boolean;
  hasApi?: boolean;
  hasMessaging?: boolean;
  hasStorage?: boolean;
  hasNotifications?: boolean;
  featureFlags?: FeatureFlagProvider;
  hasJobs?: boolean;
}): { valid: boolean; message?: string } {
  const apps = options.apps ?? ["web" as AppName];
  const billingError = billingSelectionError(options.billing);
  if (billingError !== undefined) return { valid: false, message: billingError };

  if (options.billing.length > 0 && options.database === "none") {
    return {
      valid: false,
      message:
        "Billing requires at least postgres or convex for subscriptions table, but database is none",
    };
  }
  // Auth requires DB (postgres or convex)
  const effectiveHasAuth =
    options.hasAuth ??
    (options.preset === "saas" ? true : options.preset === "frontend" ? false : undefined);
  if (effectiveHasAuth && options.database === "none") {
    return {
      valid: false,
      message: "Auth requires a database (postgres or convex) but database is none",
    };
  }
  // Explicit hasAuth true without DB also invalid for custom preset
  if (options.hasAuth === true && options.database === "none") {
    return {
      valid: false,
      message: "Auth requires a database (postgres or convex) but database is none",
    };
  }
  const effectiveHasApi =
    options.hasApi ??
    (options.preset === "saas" ? true : options.preset === "frontend" ? false : undefined);
  const billingHasAuth = effectiveHasAuth ?? options.preset === undefined;
  const billingHasApi = effectiveHasApi ?? options.preset === undefined;
  if (options.billing.length > 0 && !billingHasAuth) {
    return {
      valid: false,
      message: "Billing requires auth so provider customers can be bound to an owner",
    };
  }
  if (options.billing.length > 0 && !billingHasApi) {
    return {
      valid: false,
      message: "Billing requires the typed API transport (--with-api)",
    };
  }
  if (apps.length === 0) {
    return {
      valid: false,
      message: "At least one app target required --apps web, mobile, desktop, or combos",
    };
  }
  // Single mode always has one flat app target. Native targets are further constrained by
  // resolveCreateConfig to frontend-local capabilities because they cannot own a backend host.
  if (
    options.mode === "single" &&
    (apps as string[]).filter((a) => ["web", "mobile", "desktop"].includes(a)).length > 1
  ) {
    return {
      valid: false,
      message:
        "Single mode supports only one app target --apps web, mobile, or desktop alone, not combos. Use monorepo for web+mobile+desktop",
    };
  }
  // TanStack Start + Expo (mobile) via separate runtimes not yet supported in single template glue
  if (
    options.framework === "tanstack-start" &&
    apps.includes("mobile" as AppName) &&
    !apps.includes("web" as AppName)
  ) {
    // Allow but warn via valid — actual template still works (mobile uses nextjs for config). Keep valid for now.
  }
  // Messaging requires a database (postgres or convex) and auth (needs users table)
  // Opt-in for all presets, so explicitly check hasMessaging flag
  const hasMessaging = options.hasMessaging ?? false;
  if (hasMessaging && options.database === "none") {
    return {
      valid: false,
      message: "Messaging requires a database (postgres or convex) but database is none",
    };
  }
  if (hasMessaging && options.database !== "none" && effectiveHasAuth !== true) {
    return {
      valid: false,
      message: "Messaging requires auth (--with-auth) when enabled",
    };
  }
  if (hasMessaging && effectiveHasApi !== true) {
    return {
      valid: false,
      message: "Messaging requires the typed API transport (--with-api) when enabled",
    };
  }
  const hasStorage = options.hasStorage === true || hasMessaging;
  if (hasStorage && options.database === "none") {
    return {
      valid: false,
      message: "Storage requires a database (postgres or convex) but database is none",
    };
  }
  if (hasStorage && effectiveHasAuth !== true) {
    return {
      valid: false,
      message: "Storage requires auth (--with-auth) when enabled",
    };
  }
  if (hasStorage && effectiveHasApi !== true) {
    return {
      valid: false,
      message: "Storage requires the typed API transport (--with-api) when enabled",
    };
  }
  const hasNotifications = options.hasNotifications ?? false;
  if (hasNotifications && options.database === "none") {
    return { valid: false, message: "Notifications require persistent storage" };
  }
  if (hasNotifications && (effectiveHasAuth !== true || effectiveHasApi !== true)) {
    return { valid: false, message: "Notifications require auth and typed API transport" };
  }
  const hasRemoteFeatureFlags = options.featureFlags === "posthog";
  if (hasRemoteFeatureFlags && effectiveHasApi !== true) {
    return { valid: false, message: "Remote feature flags require typed API transport" };
  }
  const hasJobs = options.hasJobs ?? false;
  if (hasJobs && options.database === "none") {
    return { valid: false, message: "Jobs require persistent storage" };
  }
  const needsServerHost =
    effectiveHasAuth === true ||
    effectiveHasApi === true ||
    options.billing.length > 0 ||
    hasMessaging ||
    hasStorage ||
    hasNotifications ||
    hasRemoteFeatureFlags ||
    hasJobs ||
    options.cache === "redis";
  if (needsServerHost && !apps.includes("web" as AppName)) {
    return {
      valid: false,
      message:
        "Selected server capabilities require a server-capable web app. Add --apps web or disable the server capabilities",
    };
  }
  return { valid: true };
}

/* ------------------------------------------------------------------ */
/* Installer map                                                      */
/* ------------------------------------------------------------------ */

export interface BuildAddonMapInput {
  billing: BillingProviderName[];
  features: FeatureName[];
  database: DatabaseProvider;
  mode: ProjectMode;
  framework?: FrameworkName;
  apps?: AppName[];
  preset?: PresetName;
  cache?: CacheProvider;
  deploy?: DeployTarget;
  auth?: boolean;
  api?: boolean;
  email?: boolean;
  analytics?: boolean;
  agent?: boolean;
  i18n?: boolean;
  pdf?: boolean;
  messaging?: boolean;
  storage?: boolean;
  notifications?: boolean;
  featureFlags?: FeatureFlagProvider;
  jobs?: boolean;
}

/**
 * Build a map of all known addon keys to { inUse }.
 *
 * Semantics:
 * - coreAddons (lint, format, t3env, ui, tanstack, zod) always inUse true
 * - saasAddons (auth, database, api, services, email, analytics) depend on preset/overrides
 *   - preset=saas or no preset (backward compat): saasAddons true (except database handled separately)
 *   - preset=frontend: saasAddons false
 *   - preset=custom: use explicit auth/api/email/analytics/cache booleans, else false
 * - billingProviders: true if included in billing array
 * - availableFeatures: true if included in features array
 * - availableDatabases: true if database exactly matches
 * - availableModes: true if mode exactly matches
 *
 * The map mirrors create-t3-app's buildPkgInstallerMap pattern but for GhostInit's TemplateFile[] composition.
 */
export function buildAddonInstallerMap(input: BuildAddonMapInput): AddonInstallerMap {
  const allKeys = new Set<string>([
    ...defaultAddons,
    ...coreAddons,
    ...saasAddons,
    ...BILLING_PROVIDERS,
    ...availableFeatures,
    ...availableFeatureFlagProviders,
    ...availableDatabases,
    ...availableDatabases.map((database) => `database:${database}`),
    ...availableModes,
    ...availableFrameworks,
    ...availableApps,
    ...PRESETS,
    ...CACHE_PROVIDERS,
    ...availableDeployTargets,
    ...optionalAddons,
  ]);
  const map: Record<string, AddonInstaller> = {};
  for (const key of allKeys) map[key] = { inUse: false };
  // core always true
  for (const addon of coreAddons) map[addon] = { inUse: true };
  // saas conditional on preset / explicit overrides
  const preset = input.preset;
  const isSaasPreset = preset === "saas";
  const isFrontendPreset = preset === "frontend";
  const isCustomPreset = preset === "custom";
  const noPreset = preset === undefined;
  // Determine each saas addon
  const manualBillingInUse = input.billing.includes("manual");
  const authInUse =
    input.auth !== undefined ? input.auth : isSaasPreset || noPreset || manualBillingInUse;
  const apiInUse =
    input.api !== undefined ? input.api : isSaasPreset || noPreset || manualBillingInUse;
  const emailInUse =
    input.email !== undefined ? input.email : isSaasPreset || noPreset ? true : false;
  const analyticsInUse =
    input.analytics !== undefined ? input.analytics : isSaasPreset || noPreset ? true : false;
  // cache is separate provider
  const cacheInUse = input.cache ? input.cache !== "none" : false;
  // For custom with explicit flags, already handled; for frontend/custom without flags they stay false
  map["auth"] = { inUse: authInUse };
  map["api"] = { inUse: apiInUse };
  map["email"] = { inUse: emailInUse };
  map["analytics"] = { inUse: analyticsInUse };
  map["cache"] = { inUse: cacheInUse };
  map["redis"] = { inUse: cacheInUse };
  // services follows api/auth — if either off, services still emitted via core? Keep tied to api
  map["services"] = { inUse: apiInUse || authInUse };
  // database is handled separately but also via saas logic — keep compat: database addon true if db != none
  map["database"] = { inUse: input.database !== "none" };
  // Keep backward compat: still mark saasAddons via legacy if needed for tests expecting defaultAddons
  // For saas/noPreset we already set them true; for frontend they correctly stay false.
  // Ensure isCustom with explicit overrides already set
  if (isCustomPreset) {
    if (input.auth !== undefined) map["auth"] = { inUse: input.auth };
    if (input.api !== undefined) map["api"] = { inUse: input.api };
    if (input.email !== undefined) map["email"] = { inUse: input.email };
    if (input.analytics !== undefined) map["analytics"] = { inUse: input.analytics };
    if (input.agent !== undefined) map["agent"] = { inUse: input.agent };
    if (input.i18n !== undefined) map["i18n"] = { inUse: input.i18n };
    if (input.pdf !== undefined) map["pdf"] = { inUse: input.pdf };
    if (input.messaging !== undefined) map["messaging"] = { inUse: input.messaging };
    if (input.storage !== undefined) map["storage"] = { inUse: input.storage };
    if (input.notifications !== undefined) map["notifications"] = { inUse: input.notifications };
    if (input.featureFlags !== undefined)
      map["featureFlags"] = { inUse: input.featureFlags === "posthog" };
    if (input.jobs !== undefined) map["jobs"] = { inUse: input.jobs };
  }
  // isFrontend preset already handled via noPreset false logic above
  void isFrontendPreset;
  for (const m of availableModes) map[m] = { inUse: m === input.mode };
  for (const d of availableDatabases) map[d] = { inUse: false };
  map[input.database] = { inUse: true };
  // features + unified agent/i18n handling (features kept for backward compat, but new map uses agent/i18n direct)
  const harnessInUse =
    input.agent !== undefined ? input.agent : input.features.includes("agent" as FeatureName);
  const i18nInUse =
    input.i18n !== undefined ? input.i18n : input.features.includes("i18n" as FeatureName);
  map["agent"] = { inUse: harnessInUse };
  map["i18n"] = { inUse: i18nInUse };
  // pdf is opt-in toggle (default false) for all presets
  const pdfInUse = input.pdf === true;
  map["pdf"] = { inUse: pdfInUse };
  // messaging is opt-in toggle (default false) for all presets
  const messagingInUse = input.messaging === true;
  map["messaging"] = { inUse: messagingInUse };
  map["storage"] = { inUse: input.storage === true || messagingInUse || manualBillingInUse };
  map["notifications"] = { inUse: input.notifications === true };
  map["featureFlags"] = { inUse: input.featureFlags === "posthog" };
  map["posthog"] = { inUse: input.featureFlags === "posthog" };
  map["jobs"] = { inUse: input.jobs === true };
  for (const b of BILLING_PROVIDERS)
    map[b] = { inUse: input.billing.includes(b as BillingProviderName) };
  const effectiveFramework = input.framework ?? "nextjs";
  for (const f of availableFrameworks) map[f] = { inUse: f === effectiveFramework };
  const effectiveApps = input.apps ?? (["web"] as AppName[]);
  for (const a of availableApps) map[a] = { inUse: (effectiveApps as string[]).includes(a) };
  // presets
  for (const p of PRESETS) map[p] = { inUse: p === preset };
  // cache providers
  for (const c of CACHE_PROVIDERS) map[c] = { inUse: c === (input.cache ?? "none") };
  // deploy targets
  const effectiveDeploy = input.deploy ?? "none";
  for (const d of availableDeployTargets) map[d] = { inUse: d === effectiveDeploy };
  // Axis-qualified database keys remain unambiguous when cache/deploy also use
  // the public legacy key "none".
  for (const database of availableDatabases) {
    map[`database:${database}`] = { inUse: database === input.database };
  }
  return map as AddonInstallerMap;
}

export function hasAddon(map: AddonInstallerMap | undefined, key: string): boolean {
  if (!map) return false;
  return Boolean(map[key]?.inUse);
}

export function isAddonInstallerMap(input: unknown): input is AddonInstallerMap {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return false;
  const rec = input as Record<string, unknown>;
  for (const v of Object.values(rec)) {
    if (typeof v === "object" && v !== null && "inUse" in (v as Record<string, unknown>))
      return true;
  }
  return false;
}

export function getFeatureFlag(
  input: boolean | AddonInstallerMap | Record<string, { inUse?: boolean }> | undefined,
  feature: string,
): boolean {
  if (typeof input === "boolean") return input;
  if (!input) return false;
  const rec = input as Record<string, { inUse?: boolean }>;
  return Boolean(rec[feature]?.inUse);
}
