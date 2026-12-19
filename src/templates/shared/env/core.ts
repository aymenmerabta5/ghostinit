import { ENV_PLACEHOLDERS } from "../../../lib/constants.js";
import type { EnvironmentCapabilities, GlobalEnvAudience } from "../../../lib/env-manifest.js";
import type { RootSecrets } from "../../root.js";

type DatabaseVal = "postgres" | "convex" | "none" | undefined;

/**
 * Which public env prefixes and capabilities a project actually consumes.
 *
 * Public validation is runtime-specific: @repo/config/next, /vite, and /expo.
 * This audience model controls which corresponding variables appear in the
 * generated .env files; it never combines their runtime modules.
 *
 * These files used to emit all three families unconditionally, so a Next-only
 * project shipped 8 VITE_ and 8 EXPO_PUBLIC_ variables in both .env.example and
 * .env.local that nothing reads — the env files disagreed with the schema that
 * validates them.
 *
 * `capabilities` is optional: when omitted (legacy callers) every capability
 * section is emitted; generated callers pass the resolved selection so
 * unselected auth/billing/analytics/cache/storage/notifications/jobs guidance
 * never reaches the env files.
 */
export type EnvAudience = GlobalEnvAudience;

const DEFAULT_AUDIENCE: EnvAudience = {
  framework: "nextjs",
  hasWeb: true,
  hasMobile: false,
  hasDesktop: false,
  hasHarness: false,
};

/**
 * Whether a capability was selected. With no capability information, keep the
 * legacy emission; with a capabilities object, an omitted field is unselected.
 */
export function capabilitySelected(
  audience: EnvAudience,
  id: keyof EnvironmentCapabilities,
): boolean {
  const capabilities = audience.capabilities;
  if (!capabilities) return true;
  const value = capabilities[id];
  if (typeof value === "boolean") return value;
  if (value && typeof value === "object") return value.enabled !== false;
  return false;
}

/**
 * Capability selection for one generated environment audience.
 *
 * Derived from the resolved addon map so single-mode composers pass the same
 * selection monorepo root composition does. `overrides` lets a composer narrow
 * a capability that is selected on the host but not emitted for this app (for
 * example native clients have no notification inbox or job worker).
 */
export function audienceCapabilities(
  addons: Record<string, { inUse?: boolean }> | undefined,
  options: {
    billing?: readonly string[];
    overrides?: Partial<EnvironmentCapabilities>;
  } = {},
): EnvironmentCapabilities {
  const inUse = (key: string) => addons?.[key]?.inUse === true;
  return {
    transport: inUse("api"),
    auth: inUse("auth"),
    billing: { providers: [...(options.billing ?? [])] },
    messaging: inUse("messaging"),
    email: inUse("email"),
    storage: inUse("storage"),
    cache: inUse("cache"),
    analytics: inUse("analytics"),
    featureFlags: inUse("featureFlags") || inUse("posthog"),
    agent: inUse("agent"),
    notifications: inUse("notifications"),
    jobs: inUse("jobs"),
    ...options.overrides,
  };
}

/** Whether this project has a Next.js web surface (maintenance gate lives there). */
export function hasNextWeb(audience: EnvAudience): boolean {
  return (audience.hasWeb ?? true) && audience.framework !== "tanstack-start";
}

/** The web framework's own public prefix. */
export function webPublicPrefix(framework?: string): "NEXT_PUBLIC_" | "VITE_" {
  return framework === "tanstack-start" ? "VITE_" : "NEXT_PUBLIC_";
}

/** Every public prefix this project consumes, web first. */
export function publicPrefixes(audience: EnvAudience = DEFAULT_AUDIENCE): string[] {
  const hasWeb = audience.hasWeb ?? true;
  const prefixes: string[] = [];
  if (hasWeb) prefixes.push(webPublicPrefix(audience.framework));
  if (audience.hasMobile) prefixes.push("EXPO_PUBLIC_");
  if (audience.hasDesktop) prefixes.push("VITE_");
  return [...new Set(prefixes)];
}

/** `PREFIX_NAME=value` for each prefix the project actually consumes. */
export function publicVarLines(audience: EnvAudience, name: string, value: string): string[] {
  return publicPrefixes(audience).map((prefix) => `${prefix}${name}=${value}`);
}

function postgresExampleLines(projectName: string): string[] {
  return [
    "# Postgres (used when --database postgres)",
    "POSTGRES_USER=postgres",
    `POSTGRES_PASSWORD=${ENV_PLACEHOLDERS.POSTGRES_PASSWORD}`,
    "POSTGRES_HOST=localhost",
    "POSTGRES_PORT=5432",
    `POSTGRES_DB=${projectName}`,
    "DATABASE_SSL=false",
    "DATABASE_SSL_CA=",
    "DATABASE_POOL_SIZE=20",
  ];
}
function postgresLocalLines(projectName: string, secrets: RootSecrets): string[] {
  return [
    "# Postgres (used when --database postgres)",
    "POSTGRES_USER=postgres",
    `POSTGRES_PASSWORD=${secrets.postgresPassword}`,
    "POSTGRES_HOST=localhost",
    "POSTGRES_PORT=5432",
    `POSTGRES_DB=${projectName}`,
    "DATABASE_SSL=false",
    "DATABASE_SSL_CA=",
    "DATABASE_POOL_SIZE=20",
  ];
}
function convexExampleLinesFull(audience: EnvAudience): string[] {
  return [
    "# Convex (used when --database convex) — set via `bunx convex dev` or dashboard",
    `CONVEX_DEPLOYMENT=${ENV_PLACEHOLDERS.CONVEX_DEPLOYMENT}`,
    `CONVEX_URL=${ENV_PLACEHOLDERS.CONVEX_URL}`,
    ...publicVarLines(audience, "CONVEX_URL", ENV_PLACEHOLDERS.NEXT_PUBLIC_CONVEX_URL),
    `CONVEX_SITE_URL=${ENV_PLACEHOLDERS.CONVEX_SITE_URL}`,
    "# SITE_URL used by @convex-dev/better-auth crossDomain",
    `SITE_URL=${ENV_PLACEHOLDERS.SITE_URL}`,
    "# Convex functions read the DEPLOYMENT environment, not this file:",
    "#   bunx convex env set BETTER_AUTH_SECRET <secret>",
    "#   bunx convex env set SITE_URL https://your-frontend.example",
    "#   bunx convex env set BETTER_AUTH_URL https://your-frontend.example",
    "#   bunx convex env set GOOGLE_CLIENT_ID <id>   # every optional provider key",
    "#   bunx convex env set --prod NAME VALUE      # production deployment",
  ];
}
function convexLocalLinesFull(audience: EnvAudience): string[] {
  return [
    "# Convex (used when --database convex) — set via `bunx convex dev` or dashboard",
    "# CONVEX_DEPLOYMENT is set by the convex CLI; the URLs come from the .env.local that `convex dev` writes",
    `CONVEX_DEPLOYMENT=dev:example-123`,
    `CONVEX_URL=https://example-123.convex.cloud`,
    ...publicVarLines(audience, "CONVEX_URL", "https://example-123.convex.cloud"),
    `CONVEX_SITE_URL=https://example-123.convex.site`,
    `SITE_URL=http://localhost:3000`,
    "# Convex functions read the DEPLOYMENT environment, not this file:",
    "#   bunx convex env set BETTER_AUTH_SECRET <secret>",
    "#   bunx convex env set SITE_URL http://localhost:3000",
    "#   bunx convex env set BETTER_AUTH_URL http://localhost:3000",
    "#   bunx convex env set --prod NAME VALUE",
  ];
}

export function coreEnvExampleLines(
  projectName: string,
  database?: DatabaseVal | string,
  audience: EnvAudience = DEFAULT_AUDIENCE,
): string[] {
  const auth = capabilitySelected(audience, "auth");
  // Feature flags are served by the same PostHog client and the generated
  // server schema keeps BETTER_AUTH_SECRET owned by auth OR feature flags.
  // Emitting it for feature-flags-only projects keeps createEnv from throwing
  // at import; the URL stays auth-only because nothing else reads it.
  const authSecret = auth || capabilitySelected(audience, "featureFlags");
  const base = [
    "# GhostInit env — placeholders for .env.example",
    ...(authSecret ? [`BETTER_AUTH_SECRET=${ENV_PLACEHOLDERS.BETTER_AUTH_SECRET}`] : []),
    ...(auth ? ["BETTER_AUTH_URL=http://localhost:3000"] : []),
    ...publicVarLines(audience, "APP_URL", "http://localhost:3000"),
    ...(capabilitySelected(audience, "transport")
      ? publicVarLines(audience, "API_URL", "http://localhost:3000")
      : []),
    ...(audience.hasDesktop
      ? [
          "# Electron development default; set an HTTPS value in .env.production.local before packaging",
          "DESKTOP_API_URL=http://localhost:3000",
        ]
      : []),
    `APP_NAME=${projectName}`,
  ];
  const db = (database as DatabaseVal) ?? "postgres";
  if (db === "convex") {
    base.push(...convexExampleLinesFull(audience));
  } else if (db === "none") {
    base.push("# Database disabled (--database none) — no Postgres or Convex vars");
    base.push(`SITE_URL=${ENV_PLACEHOLDERS.SITE_URL}`);
  } else {
    base.push(...postgresExampleLines(projectName));
    base.push(`SITE_URL=${ENV_PLACEHOLDERS.SITE_URL}`);
    // For postgres mode still show convex placeholder as commented optional? For DX we show both? But production ready we show only postgres to avoid confusion.
    // Keep convex as commented reference when postgres to help migration.
    base.push("# Optional Convex if you switch to --database convex");
    base.push(`# CONVEX_URL=${ENV_PLACEHOLDERS.CONVEX_URL}`);
  }
  if (capabilitySelected(audience, "transport")) {
    base.push(
      "# ENABLE_OPENAPI=false disables the generated OpenAPI routes in development (production always disables them)",
    );
    base.push("# ENABLE_OPENAPI=");
  }
  if (hasNextWeb(audience)) {
    base.push("");
    base.push("# Maintenance mode — MAINTENANCE_MODE=true serves /maintenance to visitors");
    base.push("MAINTENANCE_MODE=false");
    base.push(
      "# Optional bypass: submit this token through the /maintenance form; never place it in a URL",
    );
    base.push("# MAINTENANCE_BYPASS_TOKEN=");
  }
  if (auth) {
    base.push("");
    base.push(
      "# Set true only when the origin is private and your proxy overwrites X-Forwarded-For",
    );
    base.push(
      "# Required for non-local BETTER_AUTH_URL values so rate limiting never shares one fallback bucket",
    );
    base.push("TRUSTED_PROXY=false");
    base.push("");
    base.push("# OAuth — optional, set to enable social login (google, github)");
    base.push(`GOOGLE_CLIENT_ID=${ENV_PLACEHOLDERS.GOOGLE_CLIENT_ID}`);
    base.push(`GOOGLE_CLIENT_SECRET=${ENV_PLACEHOLDERS.GOOGLE_CLIENT_SECRET}`);
    base.push(`GITHUB_CLIENT_ID=${ENV_PLACEHOLDERS.GITHUB_CLIENT_ID}`);
    base.push(`GITHUB_CLIENT_SECRET=${ENV_PLACEHOLDERS.GITHUB_CLIENT_SECRET}`);
  }
  return base;
}
export function coreEnvLocalLines(
  projectName: string,
  secrets: RootSecrets,
  database?: DatabaseVal | string,
  audience: EnvAudience = DEFAULT_AUDIENCE,
): string[] {
  const auth = capabilitySelected(audience, "auth");
  const authSecret = auth || capabilitySelected(audience, "featureFlags");
  const base = [
    ...(authSecret ? [`BETTER_AUTH_SECRET=${secrets.authSecret}`] : []),
    ...(auth ? ["BETTER_AUTH_URL=http://localhost:3000"] : []),
    ...publicVarLines(audience, "APP_URL", "http://localhost:3000"),
    ...(capabilitySelected(audience, "transport")
      ? publicVarLines(audience, "API_URL", "http://localhost:3000")
      : []),
    ...(audience.hasDesktop
      ? [
          "# DESKTOP_API_URL defaults to http://localhost:3000 only in development",
          "# Set DESKTOP_API_URL=https://api.example.com in .env.production.local before packaging",
        ]
      : []),
    `APP_NAME=${projectName}`,
  ];
  const db = (database as DatabaseVal) ?? "postgres";
  if (db === "convex") {
    base.push(...convexLocalLinesFull(audience));
  } else if (db === "none") {
    base.push("# Database disabled (--database none)");
  } else {
    base.push(...postgresLocalLines(projectName, secrets));
  }
  if (hasNextWeb(audience)) {
    base.push("");
    base.push("# Maintenance mode — MAINTENANCE_MODE=true serves /maintenance to visitors");
    base.push("MAINTENANCE_MODE=false");
    base.push(
      "# Optional bypass: submit this token through the /maintenance form; never place it in a URL",
    );
    base.push("# MAINTENANCE_BYPASS_TOKEN=");
  }
  if (auth) {
    base.push("");
    base.push(
      "# Set true only when the origin is private and your proxy overwrites X-Forwarded-For",
    );
    base.push(
      "# Required for non-local BETTER_AUTH_URL values so rate limiting never shares one fallback bucket",
    );
    base.push("TRUSTED_PROXY=false");
    base.push("");
    base.push("# OAuth — optional, set to enable social login (google, github)");
    base.push(`GOOGLE_CLIENT_ID=${ENV_PLACEHOLDERS.GOOGLE_CLIENT_ID}`);
    base.push(`GOOGLE_CLIENT_SECRET=${ENV_PLACEHOLDERS.GOOGLE_CLIENT_SECRET}`);
    base.push(`GITHUB_CLIENT_ID=${ENV_PLACEHOLDERS.GITHUB_CLIENT_ID}`);
    base.push(`GITHUB_CLIENT_SECRET=${ENV_PLACEHOLDERS.GITHUB_CLIENT_SECRET}`);
  }
  return base;
}

export function convexEnvExampleLines(audience: EnvAudience = DEFAULT_AUDIENCE): string[] {
  return [
    "# Convex deployment",
    `CONVEX_DEPLOYMENT=${ENV_PLACEHOLDERS.CONVEX_DEPLOYMENT}`,
    `CONVEX_URL=${ENV_PLACEHOLDERS.CONVEX_URL}`,
    ...publicVarLines(audience, "CONVEX_URL", ENV_PLACEHOLDERS.NEXT_PUBLIC_CONVEX_URL),
    `CONVEX_SITE_URL=${ENV_PLACEHOLDERS.CONVEX_SITE_URL}`,
    `SITE_URL=${ENV_PLACEHOLDERS.SITE_URL}`,
  ];
}
export function convexEnvLocalLines(audience: EnvAudience = DEFAULT_AUDIENCE): string[] {
  return [
    "# Convex deployment — generated by `bunx convex dev`",
    `CONVEX_DEPLOYMENT=dev:example-123`,
    `CONVEX_URL=https://example-123.convex.cloud`,
    ...publicVarLines(audience, "CONVEX_URL", "https://example-123.convex.cloud"),
    `CONVEX_SITE_URL=https://example-123.convex.site`,
    `SITE_URL=http://localhost:3000`,
  ];
}
export function resendExampleLines(projectName: string): string[] {
  return [
    `RESEND_API_KEY=${ENV_PLACEHOLDERS.RESEND_API_KEY}`,
    "EMAIL_FROM=noreply@example.com",
    `EMAIL_FROM_NAME=${projectName}`,
    "",
  ];
}
export function resendLocalLines(projectName: string, secrets: RootSecrets): string[] {
  return [
    // Resend issues this key — fall back to the placeholder rather than inventing
    // one, so an unconfigured project fails loudly at the vendor boundary.
    `RESEND_API_KEY=${secrets.resendApiKey ?? ENV_PLACEHOLDERS.RESEND_API_KEY}`,
    "EMAIL_FROM=noreply@example.com",
    `EMAIL_FROM_NAME=${projectName}`,
    "",
  ];
}
