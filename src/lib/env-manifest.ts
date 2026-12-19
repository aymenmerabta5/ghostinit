/**
 * Environment manifest — single source of truth for env vars.
 *
 * Fixes 5-place fragility: previously adding a var required editing
 * 1) src/lib/constants.ts ENV_PLACEHOLDERS
 * 2) src/templates/shared/env/* builders
 * 3) src/templates/root/turbo.ts globalEnv
 * 4) root turbo.json globalEnv
 * 5) CONTRIBUTING.md + AGENTS.md
 *
 * Now: edit this file only. All consumers derive from it.
 * - ENV_PLACEHOLDERS: placeholder values for .env.example / .env.local
 * - GLOBAL_ENV_KEYS: exhaustive turbo globalEnv (host + generated)
 * - CONVEX_ENV_KEYS: subset for convex (re-exported via constants.ts)
 *
 * Generated builders (billing.ts, core.ts, builders.ts) and
 * host turbo.json are derived from this manifest via imports or
 * scripts/sync-turbo-env.ts.
 */

export const ENV_PLACEHOLDERS = {
  BETTER_AUTH_SECRET: "REPLACE_WITH_A_STRONG_SECRET_AT_LEAST_32_CHARS",
  POSTGRES_PASSWORD: "REPLACE_WITH_A_STRONG_POSTGRES_PASSWORD",
  RESEND_API_KEY: "REPLACE_WITH_RESEND_API_KEY",
  GOOGLE_CLIENT_ID: "REPLACE_WITH_GOOGLE_CLIENT_ID",
  GOOGLE_CLIENT_SECRET: "REPLACE_WITH_GOOGLE_CLIENT_SECRET",
  GITHUB_CLIENT_ID: "REPLACE_WITH_GITHUB_CLIENT_ID",
  GITHUB_CLIENT_SECRET: "REPLACE_WITH_GITHUB_CLIENT_SECRET",
  STRIPE_SECRET_KEY: "REPLACE_WITH_STRIPE_SECRET_KEY",
  STRIPE_WEBHOOK_SECRET: "REPLACE_WITH_STRIPE_WEBHOOK_SECRET",
  STRIPE_PUBLISHABLE_KEY: "pk_test_REPLACE",
  BILLING_STRIPE_PRO_PRICE_ID: "REPLACE_WITH_STRIPE_PRO_PRICE_ID",
  CHARGILY_API_KEY: "REPLACE_WITH_CHARGILY_API_KEY",
  CHARGILY_SECRET_KEY: "REPLACE_WITH_CHARGILY_SECRET_KEY",
  CHARGILY_WEBHOOK_SECRET: "REPLACE_WITH_CHARGILY_WEBHOOK_SECRET",
  BILLING_CHARGILY_PRO_PRICE_ID: "REPLACE_WITH_CHARGILY_PRO_PRICE_ID",
  PADDLE_API_KEY: "REPLACE_WITH_PADDLE_API_KEY",
  PADDLE_WEBHOOK_SECRET: "REPLACE_WITH_PADDLE_WEBHOOK_SECRET",
  PADDLE_CLIENT_TOKEN: "pdl_ntf_REPLACE",
  BILLING_PADDLE_PRO_PRICE_ID: "REPLACE_WITH_PADDLE_PRO_PRICE_ID",
  POLAR_ACCESS_TOKEN: "REPLACE_WITH_POLAR_ACCESS_TOKEN",
  POLAR_WEBHOOK_SECRET: "REPLACE_WITH_POLAR_WEBHOOK_SECRET",
  POLAR_ORG_ID: "REPLACE_WITH_POLAR_ORG_ID",
  BILLING_POLAR_PRO_PRODUCT_ID: "REPLACE_WITH_POLAR_PRO_PRODUCT_ID",
  POSTHOG_KEY: "phc_REPLACE_WITH_POSTHOG_KEY",
  FEATURE_FLAG_TIMEOUT_MS: "2500",
  NOTIFICATION_TOKEN_ENCRYPTION_KEY: "REPLACE_WITH_32_BYTE_BASE64URL_KEY",
  AI_GATEWAY_API_KEY: "REPLACE_WITH_AI_GATEWAY_API_KEY",
  HARNESS_INTERNAL_AUTH_SECRET: "REPLACE_WITH_A_STRONG_RANDOM_SECRET_AT_LEAST_32_CHARS",
  EVE_NEXT_PRODUCTION_ORIGIN: "",
  EVE_NEXT_PRODUCTION_PORT: "4274",
  JOB_WORKER_ID: "",
  JOB_WORKER_POLL_MS: "1000",
  JOB_HEARTBEAT_MS: "10000",
  JOB_LEASE_MS: "30000",
  JOB_SCHEDULER_TICK_MS: "30000",
  UPSTASH_REDIS_REST_URL: "REPLACE_WITH_UPSTASH_REDIS_REST_URL",
  UPSTASH_REDIS_REST_TOKEN: "REPLACE_WITH_UPSTASH_REDIS_REST_TOKEN",
  STORAGE_DRIVER: "local",
  STORAGE_BUCKET: "REPLACE_WITH_STORAGE_BUCKET",
  S3_BUCKET: "REPLACE_WITH_STORAGE_BUCKET",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY_ID: "REPLACE_WITH_S3_ACCESS_KEY_ID",
  S3_SECRET_ACCESS_KEY: "REPLACE_WITH_S3_SECRET_ACCESS_KEY",
  S3_ENDPOINT: "",
  S3_PUBLIC_URL: "",
  UPLOADS_DIR: "./data/uploads",
  CONVEX_DEPLOYMENT: "REPLACE_WITH_CONVEX_DEPLOYMENT_dev:example-123",
  CONVEX_URL: "REPLACE_WITH_CONVEX_URL_https://example-123.convex.cloud",
  NEXT_PUBLIC_CONVEX_URL: "REPLACE_WITH_CONVEX_URL_https://example-123.convex.cloud",
  CONVEX_SITE_URL: "REPLACE_WITH_CONVEX_SITE_URL_https://example-123.convex.site",
  SITE_URL: "http://localhost:3000",
} as const;

export const CONVEX_ENV_KEYS = [
  "CONVEX_DEPLOYMENT",
  "CONVEX_URL",
  "NEXT_PUBLIC_CONVEX_URL",
  "VITE_CONVEX_URL",
  "EXPO_PUBLIC_CONVEX_URL",
  "CONVEX_SITE_URL",
  "SITE_URL",
] as const;

/**
 * Exhaustive globalEnv for turbo — host + generated.
 * Ordered: core, auth, billing per provider, analytics, convex, deploy, wildcards.
 * Wildcards last (NEXT_PUBLIC_*, VITE_*, EXPO_PUBLIC_*, DESKTOP_*).
 */
export const GLOBAL_ENV_KEYS: readonly string[] = [
  "NODE_ENV",
  "RUNTIME",
  "APP_NAME",
  "TRUSTED_PROXY",
  "MAINTENANCE_MODE",
  "MAINTENANCE_BYPASS_TOKEN",
  "DATABASE_URL",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "POSTGRES_HOST",
  "POSTGRES_PORT",
  "POSTGRES_DB",
  "DATABASE_SSL",
  "DATABASE_SSL_CA",
  "DATABASE_POOL_SIZE",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "NEXT_PUBLIC_APP_URL",
  "VITE_APP_URL",
  "RESEND_API_KEY",
  "RESEND_FROM",
  "EMAIL_FROM",
  "EMAIL_FROM_NAME",
  // Stripe
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PUBLISHABLE_KEY",
  "BILLING_STRIPE_PRO_PRICE_ID",
  "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  "VITE_STRIPE_PUBLISHABLE_KEY",
  // Chargily
  "CHARGILY_API_KEY",
  "CHARGILY_SECRET_KEY",
  "CHARGILY_MODE",
  "CHARGILY_WEBHOOK_SECRET",
  "BILLING_CHARGILY_PRO_PRICE_ID",
  // Paddle
  "PADDLE_API_KEY",
  "PADDLE_WEBHOOK_SECRET",
  "PADDLE_CLIENT_TOKEN",
  "PADDLE_ENVIRONMENT",
  "NEXT_PUBLIC_PADDLE_CLIENT_TOKEN",
  "NEXT_PUBLIC_PADDLE_ENVIRONMENT",
  "VITE_PADDLE_CLIENT_TOKEN",
  "VITE_PADDLE_ENVIRONMENT",
  "BILLING_PADDLE_PRO_PRICE_ID",
  // Polar
  "POLAR_ACCESS_TOKEN",
  "POLAR_WEBHOOK_SECRET",
  "POLAR_ORG_ID",
  "POLAR_ENVIRONMENT",
  "POLAR_CLIENT_ID",
  "BILLING_POLAR_PRO_PRODUCT_ID",
  // PostHog / analytics
  "POSTHOG_HOST",
  "POSTHOG_API_KEY",
  "FEATURE_FLAG_TIMEOUT_MS",
  "NEXT_PUBLIC_POSTHOG_KEY",
  "NEXT_PUBLIC_POSTHOG_HOST",
  "NEXT_PUBLIC_POSTHOG_SESSION_RECORDING",
  "NEXT_PUBLIC_POSTHOG_AUTOCAPTURE",
  "VITE_POSTHOG_KEY",
  "VITE_POSTHOG_HOST",
  "VITE_POSTHOG_SESSION_RECORDING",
  "VITE_POSTHOG_AUTOCAPTURE",
  "ANALYTICS_DISABLED",
  "NEXT_PUBLIC_ANALYTICS_DISABLED",
  "VITE_ANALYTICS_DISABLED",
  // Notification inbox/device security
  "NOTIFICATION_TOKEN_ENCRYPTION_KEY",
  // Agent durable-runtime integration
  "AI_GATEWAY_API_KEY",
  "HARNESS_INTERNAL_AUTH_SECRET",
  "EVE_NEXT_PRODUCTION_ORIGIN",
  "EVE_NEXT_PRODUCTION_PORT",
  // Durable jobs
  "JOB_WORKER_ID",
  "JOB_WORKER_POLL_MS",
  "JOB_HEARTBEAT_MS",
  "JOB_LEASE_MS",
  "JOB_SCHEDULER_TICK_MS",
  // Convex (expanded via CONVEX_ENV_KEYS for single source, keep explicit for readability)
  "VITE_CONVEX_URL",
  "NEXT_PUBLIC_CONVEX_URL",
  "CONVEX_URL",
  "CONVEX_DEPLOYMENT",
  // Electron / deploy
  "ELECTRON_IS_DEV",
  "ELECTRON_*",
  // Wildcards — must be last for turbo cache correctness
  "NEXT_PUBLIC_*",
  "VITE_*",
  "EXPO_PUBLIC_*",
  "DESKTOP_*",
  // Explicit EXPO_PUBLIC_ keys (also covered by wildcard but explicit for cache precision)
  "EXPO_PUBLIC_APP_URL",
  "EXPO_PUBLIC_API_URL",
  "EXPO_PUBLIC_POSTHOG_KEY",
  "EXPO_PUBLIC_POSTHOG_HOST",
  "EXPO_PUBLIC_POSTHOG_SESSION_RECORDING",
  "EXPO_PUBLIC_POSTHOG_AUTOCAPTURE",
  "EXPO_PUBLIC_ANALYTICS_DISABLED",
  "EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  "EXPO_PUBLIC_PADDLE_CLIENT_TOKEN",
  "EXPO_PUBLIC_PADDLE_ENVIRONMENT",
  // Cache
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  // Messaging — WS URLs derived from APP_URL but explicit for turbo cache precision
  // Postgres: WS via oRPC (Bun.serve / crossws), Convex: no WS (native reactivity), ignored when messaging off
  "NEXT_PUBLIC_WS_URL",
  "VITE_WS_URL",
  "EXPO_PUBLIC_WS_URL",
  "WS_URL",
  "STORAGE_DRIVER",
  "STORAGE_BUCKET",
  "S3_BUCKET",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_ENDPOINT",
  "S3_PUBLIC_URL",
  "UPLOADS_DIR",
  // Convex — re-include via spread to ensure single source stays authoritative
  ...CONVEX_ENV_KEYS,
] as const;

/**
 * Capability selection for environment ownership.
 *
 * Inside a provided capabilities object, omitted fields are unselected;
 * resolved project configs always provide every field. Billing accepts a
 * boolean for "enabled with unknown providers" and the resolved
 * `{ enabled, providers }` object.
 */
export interface EnvironmentCapabilities {
  readonly transport?: boolean;
  readonly auth?: boolean;
  readonly billing?:
    | boolean
    | { readonly enabled?: boolean; readonly providers?: readonly string[] };
  readonly messaging?: boolean;
  readonly email?: boolean;
  readonly storage?: boolean;
  readonly cache?: CapabilityToggle;
  readonly analytics?: boolean;
  readonly featureFlags?: CapabilityToggle;
  readonly agent?: boolean;
  readonly notifications?: boolean;
  readonly jobs?: CapabilityToggle;
}

/** Resolved capabilities carry provider metadata; only `enabled` matters here. */
export type CapabilityToggle = boolean | { readonly enabled?: boolean };

function capabilityEnabled(value: CapabilityToggle | undefined): boolean {
  if (typeof value === "boolean") return value;
  return value?.enabled === true;
}

/**
 * Structural ownership for one environment key.
 *
 * `targets` are generated app targets (`nextjs`, `tanstack-start`, `expo`,
 * `electron`); omitting them keeps every public prefix (host manifest).
 * Omitting `capabilities` keeps every capability-owned key; the host turbo.json
 * intentionally stays exhaustive while generated projects are filtered.
 */
export interface EnvironmentOwnership {
  readonly targets?: readonly string[];
  readonly database?: "postgres" | "convex" | "none";
  readonly capabilities?: EnvironmentCapabilities;
}

export interface GlobalEnvAudience {
  readonly framework?: "nextjs" | "tanstack-start" | string;
  readonly hasWeb?: boolean;
  readonly hasMobile?: boolean;
  readonly hasDesktop?: boolean;
  readonly hasHarness?: boolean;
  readonly database?: "postgres" | "convex" | "none";
  /** Selected capabilities; omit to keep every capability-owned key (host). */
  readonly capabilities?: EnvironmentCapabilities;
}

const HARNESS_ENV_KEYS = new Set([
  "AI_GATEWAY_API_KEY",
  "HARNESS_INTERNAL_AUTH_SECRET",
  "EVE_NEXT_PRODUCTION_ORIGIN",
  "EVE_NEXT_PRODUCTION_PORT",
]);

const CORE_ENVIRONMENT_KEYS = new Set([
  "NODE_ENV",
  "RUNTIME",
  "APP_NAME",
  "SITE_URL",
  "NEXT_PUBLIC_APP_URL",
  "VITE_APP_URL",
  "EXPO_PUBLIC_APP_URL",
  "DESKTOP_API_URL",
  "NEXT_PUBLIC_*",
  "VITE_*",
  "EXPO_PUBLIC_*",
  "DESKTOP_*",
  "ELECTRON_*",
  "ELECTRON_IS_DEV",
]);

const BILLING_PROVIDERS = ["stripe", "chargily", "paddle", "polar"] as const;

function targetConsumesEnvironmentKey(key: string, targets: readonly string[]): boolean {
  if (key.startsWith("NEXT_PUBLIC_")) return targets.includes("nextjs");
  if (key.startsWith("VITE_"))
    return targets.includes("tanstack-start") || targets.includes("electron");
  if (key.startsWith("EXPO_PUBLIC_")) return targets.includes("expo");
  if (key.startsWith("DESKTOP_") || key.startsWith("ELECTRON_"))
    return targets.includes("electron");
  return true;
}

function billingEnabled(capabilities: EnvironmentCapabilities): boolean {
  const billing = capabilities.billing;
  if (billing === undefined) return false;
  if (typeof billing === "boolean") return billing;
  return billing.enabled ?? (billing.providers?.length ?? 0) > 0;
}

function billingProviders(capabilities: EnvironmentCapabilities): readonly string[] {
  const billing = capabilities.billing;
  if (billing === true) return BILLING_PROVIDERS;
  if (!billing) return [];
  return billing.providers ?? [];
}

/**
 * Environment ownership policy for the manifest and generated turbo scoring.
 * Throws for a key that no capability or app target owns, so a new manifest
 * entry cannot silently leak into every project.
 */
export function environmentKeyIsEnabled(key: string, ownership: EnvironmentOwnership): boolean {
  const upper = key.toUpperCase();
  const { targets, capabilities } = ownership;
  if (targets && !targetConsumesEnvironmentKey(key, targets)) return false;
  if (!capabilities) return true;
  if (upper === "MAINTENANCE_MODE" || upper === "MAINTENANCE_BYPASS_TOKEN") {
    return targets?.includes("nextjs") ?? true;
  }
  const provider = BILLING_PROVIDERS.find((candidate) => upper.includes(candidate.toUpperCase()));
  if (provider) {
    return billingEnabled(capabilities) && billingProviders(capabilities).includes(provider);
  }
  if (CORE_ENVIRONMENT_KEYS.has(upper)) return true;
  if (upper === "BETTER_AUTH_SECRET") {
    return capabilities.auth === true || capabilityEnabled(capabilities.featureFlags);
  }
  if (
    upper.includes("BETTER_AUTH") ||
    upper.includes("GITHUB") ||
    upper.includes("GOOGLE") ||
    upper === "TRUSTED_PROXY"
  ) {
    return capabilities.auth === true;
  }
  if (upper.includes("POSTGRES") || upper.startsWith("DATABASE_")) {
    return ownership.database === undefined || ownership.database === "postgres";
  }
  if (upper.includes("CONVEX")) {
    return ownership.database === undefined || ownership.database === "convex";
  }
  if (upper.includes("RESEND") || upper.startsWith("EMAIL_")) return capabilities.email === true;
  if (upper === "AI_GATEWAY_API_KEY" || upper.startsWith("EVE_") || upper.startsWith("HARNESS_")) {
    return capabilities.agent === true;
  }
  if (upper === "NOTIFICATION_TOKEN_ENCRYPTION_KEY") return capabilities.notifications === true;
  if (upper.startsWith("JOB_")) return capabilityEnabled(capabilities.jobs);
  if (
    /^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_)POSTHOG_/.test(upper) ||
    /^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_)?ANALYTICS_DISABLED$/.test(upper)
  ) {
    return capabilities.analytics === true || capabilityEnabled(capabilities.featureFlags);
  }
  if (upper.includes("POSTHOG") || upper === "FEATURE_FLAG_TIMEOUT_MS") {
    return capabilities.analytics === true || capabilityEnabled(capabilities.featureFlags);
  }
  if (upper.includes("UPSTASH") || upper.includes("REDIS")) {
    return (
      capabilityEnabled(capabilities.cache) ||
      (capabilities.auth === true && capabilities.transport === true)
    );
  }
  if (upper.startsWith("STORAGE_") || upper.startsWith("S3_") || upper === "UPLOADS_DIR") {
    return capabilities.storage === true || capabilities.messaging === true;
  }
  if (upper.includes("_WS_") || upper === "WS_URL") return capabilities.messaging === true;
  if (upper.includes("API_URL")) return capabilities.transport === true;
  throw new Error(
    `[ghostinit] Generated environment key ${key} has no capability or target ownership rule`,
  );
}

function audienceTargets(audience: GlobalEnvAudience): string[] {
  const targets: string[] = [];
  if (audience.hasWeb ?? true) {
    targets.push(audience.framework === "tanstack-start" ? "tanstack-start" : "nextjs");
  }
  if (audience.hasMobile) targets.push("expo");
  if (audience.hasDesktop) targets.push("electron");
  return targets;
}

/** Deduplicated globalEnv preserving order — use for turbo.json generation. */
export function getGlobalEnvKeys(
  runtime: "node" | "bun" = "bun",
  audience?: GlobalEnvAudience,
): string[] {
  // Execution runtime selection must not change package-manager cache keys.
  // The canonical Bun version is the only supported package manager for every runtime.
  void runtime;
  const deduped = [...new Set(GLOBAL_ENV_KEYS)];
  if (!audience) return deduped;

  const targets = audienceTargets(audience);
  return deduped.filter((key) => {
    if (!audience.capabilities && audience.hasHarness !== true && HARNESS_ENV_KEYS.has(key)) {
      return false;
    }
    return environmentKeyIsEnabled(key, {
      targets,
      database: audience.database,
      capabilities: audience.capabilities,
    });
  });
}
