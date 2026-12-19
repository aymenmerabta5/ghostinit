import { file, type TemplateFile } from "../../shared.js";
import type { RootSecrets } from "../../root.js";
import type { BillingProviderName } from "../../../lib/addons.js";
import { ENV_PLACEHOLDERS } from "../../../lib/constants.js";
import { analyticsEnvLines } from "../analytics-env.js";
import { billingEnvLines, billingEnvLocalLines, billingEnvLocalLinesFiltered } from "./billing.js";
import {
  capabilitySelected,
  coreEnvExampleLines,
  coreEnvLocalLines,
  publicPrefixes,
  resendExampleLines,
  resendLocalLines,
  type EnvAudience,
} from "./core.js";

type EnvMode = "monorepo" | "single";

/** Whether billing is selected; no capability information keeps legacy output. */
function billingEnabled(audience: EnvAudience): boolean {
  const billing = audience.capabilities?.billing;
  if (billing === undefined) return audience.capabilities === undefined;
  if (typeof billing === "boolean") return billing;
  return billing.enabled ?? (billing.providers?.length ?? 0) > 0;
}

/** Shared rate limiting needs Redis even when the cache capability is off. */
function cacheEnabled(audience: EnvAudience): boolean {
  return (
    capabilitySelected(audience, "cache") ||
    (capabilitySelected(audience, "auth") && capabilitySelected(audience, "transport"))
  );
}

function notificationEnvLines(key: string): string[] {
  return [
    "# Notifications — self-issued device-token protection key",
    `NOTIFICATION_TOKEN_ENCRYPTION_KEY=${key}`,
  ];
}

function jobsEnvLines(): string[] {
  return [
    "# Durable jobs — bounded worker and scheduler timings",
    `JOB_WORKER_ID=${ENV_PLACEHOLDERS.JOB_WORKER_ID}`,
    `JOB_WORKER_POLL_MS=${ENV_PLACEHOLDERS.JOB_WORKER_POLL_MS}`,
    `JOB_HEARTBEAT_MS=${ENV_PLACEHOLDERS.JOB_HEARTBEAT_MS}`,
    `JOB_LEASE_MS=${ENV_PLACEHOLDERS.JOB_LEASE_MS}`,
    `JOB_SCHEDULER_TICK_MS=${ENV_PLACEHOLDERS.JOB_SCHEDULER_TICK_MS}`,
  ];
}

function harnessEnvLines(internalAuthSecret: string, audience: EnvAudience): string[] {
  // TanStack Start proxies through its own facade to the private Harness
  // backend. The loopback origin is derived from EVE_NEXT_PRODUCTION_PORT at
  // runtime, so an operator changing the port cannot desynchronize the pair.
  // Next.js keeps the integrated withEve default (empty = same origin).
  const tanstack = audience.framework === "tanstack-start";
  return [
    "# Agent durable agent — string model IDs use Vercel AI Gateway",
    `AI_GATEWAY_API_KEY=${ENV_PLACEHOLDERS.AI_GATEWAY_API_KEY}`,
    `HARNESS_INTERNAL_AUTH_SECRET=${internalAuthSecret}`,
    tanstack
      ? "# TanStack Start derives the private Harness loopback origin from EVE_NEXT_PRODUCTION_PORT; set EVE_NEXT_PRODUCTION_ORIGIN only for a remote Harness service"
      : "# Leave origin empty for the integrated withEve process; set it for a separate Agent service",
    `EVE_NEXT_PRODUCTION_ORIGIN=${ENV_PLACEHOLDERS.EVE_NEXT_PRODUCTION_ORIGIN}`,
    `EVE_NEXT_PRODUCTION_PORT=${ENV_PLACEHOLDERS.EVE_NEXT_PRODUCTION_PORT}`,
  ];
}

function cacheEnvExampleLines(): string[] {
  return [
    "# Shared production API rate limiting and optional cache — Upstash Redis",
    `UPSTASH_REDIS_REST_URL=${ENV_PLACEHOLDERS.UPSTASH_REDIS_REST_URL}`,
    `UPSTASH_REDIS_REST_TOKEN=${ENV_PLACEHOLDERS.UPSTASH_REDIS_REST_TOKEN}`,
  ];
}

function cacheEnvLocalLines(): string[] {
  // Upstash is third-party, never minted — placeholder stays until user fills
  return [
    "# Shared production API rate limiting and optional cache — Upstash Redis",
    `UPSTASH_REDIS_REST_URL=${ENV_PLACEHOLDERS.UPSTASH_REDIS_REST_URL}`,
    `UPSTASH_REDIS_REST_TOKEN=${ENV_PLACEHOLDERS.UPSTASH_REDIS_REST_TOKEN}`,
  ];
}

function storageEnvLines(): string[] {
  return [
    "# Attachment storage — local by default; switch STORAGE_DRIVER=s3 explicitly",
    `STORAGE_DRIVER=${ENV_PLACEHOLDERS.STORAGE_DRIVER}`,
    `UPLOADS_DIR=${ENV_PLACEHOLDERS.UPLOADS_DIR}`,
    `STORAGE_BUCKET=${ENV_PLACEHOLDERS.STORAGE_BUCKET}`,
    `S3_REGION=${ENV_PLACEHOLDERS.S3_REGION}`,
    `S3_ACCESS_KEY_ID=${ENV_PLACEHOLDERS.S3_ACCESS_KEY_ID}`,
    `S3_SECRET_ACCESS_KEY=${ENV_PLACEHOLDERS.S3_SECRET_ACCESS_KEY}`,
    `S3_ENDPOINT=${ENV_PLACEHOLDERS.S3_ENDPOINT}`,
    `S3_PUBLIC_URL=${ENV_PLACEHOLDERS.S3_PUBLIC_URL}`,
  ];
}

export function envExampleContent(
  projectName: string,
  billingProviders: BillingProviderName[] = [],
  includeResend = true,
  runtime = "bun",
  mode: EnvMode = "monorepo",
  database: "postgres" | "convex" | "none" | string = "postgres",
  audience: EnvAudience = { framework: "nextjs", hasMobile: false },
): string {
  const lines: string[] = [];
  lines.push(...coreEnvExampleLines(projectName, database, audience));
  lines.push("");
  if (includeResend) lines.push(...resendExampleLines(projectName));
  if (billingEnabled(audience)) lines.push(...billingEnvLines(billingProviders, audience));
  if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
  if (capabilitySelected(audience, "analytics") || capabilitySelected(audience, "featureFlags")) {
    lines.push(...analyticsEnvLines(audience));
    lines.push("");
  }
  if (cacheEnabled(audience)) {
    lines.push(...cacheEnvExampleLines());
    lines.push("");
  }
  if (capabilitySelected(audience, "storage") || capabilitySelected(audience, "messaging")) {
    lines.push(...storageEnvLines());
    lines.push("");
  }
  if (capabilitySelected(audience, "notifications")) {
    lines.push(...notificationEnvLines(ENV_PLACEHOLDERS.NOTIFICATION_TOKEN_ENCRYPTION_KEY));
    lines.push("");
  }
  if (capabilitySelected(audience, "jobs")) {
    lines.push(...jobsEnvLines());
    lines.push("");
  }
  if (audience.hasHarness) {
    lines.push(...harnessEnvLines(ENV_PLACEHOLDERS.HARNESS_INTERNAL_AUTH_SECRET, audience));
    lines.push("");
  }
  if (mode === "monorepo") {
    lines.push("# oRPC contract-first, single port 3000");
    lines.push("# No separate API_PORT");
    lines.push("");
  }
  lines.push(`# Runtime ${runtime}`);
  lines.push(`RUNTIME=${runtime}`);
  lines.push("");
  return lines.join("\n") + "\n";
}

export function envPlaceholderContent(projectName: string): string {
  return envExampleContent(
    projectName,
    ["stripe", "chargily", "paddle", "polar"],
    true,
    "bun",
    "monorepo",
  );
}

function parseEnvMode(value: unknown): EnvMode | undefined {
  if (value === "monorepo" || value === "single") return value;
  return undefined;
}

export function envLocalContent(
  projectNameOrSecrets: string | RootSecrets,
  secretsOrBilling: RootSecrets | BillingProviderName[],
  billingProvidersOrMode?: BillingProviderName[] | string,
  mode?: string,
  runtime?: string,
): string {
  let projectName: string;
  let secrets: RootSecrets;
  let billingProviders: BillingProviderName[] = [];
  let _effectiveMode: EnvMode = "monorepo";
  let effectiveRuntime = "bun";
  if (typeof projectNameOrSecrets === "string") {
    projectName = projectNameOrSecrets;
    secrets = secretsOrBilling as RootSecrets;
    if (Array.isArray(billingProvidersOrMode))
      billingProviders = billingProvidersOrMode as BillingProviderName[];
    const parsedMode = parseEnvMode(mode);
    if (parsedMode) _effectiveMode = parsedMode;
    else {
      const parsedAlt = parseEnvMode(billingProvidersOrMode);
      if (parsedAlt) _effectiveMode = parsedAlt;
    }
    if (typeof runtime === "string") effectiveRuntime = runtime;
  } else {
    secrets = projectNameOrSecrets as RootSecrets;
    billingProviders = (secretsOrBilling as BillingProviderName[]) ?? [];
    const rec = secrets as unknown as { appName?: string };
    projectName = rec.appName ?? "ghostinit-app";
    const parsed = parseEnvMode(billingProvidersOrMode);
    if (parsed) _effectiveMode = parsed;
  }
  if (!projectName) projectName = "ghostinit-app";
  const lines: string[] = [];
  // Detect database from overload? For backwards compat, we look at second arg maybe?
  // In this legacy overload we don't have database param, default to postgres.
  // New callers should use filteredEnvLocal with database param via sharedFiltered.
  // Legacy positional overload with no framework information: assume the
  // Next.js default rather than emitting every prefix family.
  const audience: EnvAudience = { framework: "nextjs", hasMobile: false };
  lines.push(...coreEnvLocalLines(projectName, secrets, "postgres", audience));
  lines.push("");
  lines.push(...resendLocalLines(projectName, secrets));
  if (billingProviders.length === 0) lines.push(...billingEnvLocalLines(secrets, [], audience));
  else lines.push(...billingEnvLocalLinesFiltered(secrets, billingProviders, audience));
  lines.push(...analyticsEnvLines(audience));
  lines.push("");
  lines.push(...cacheEnvLocalLines());
  lines.push("");
  lines.push(...storageEnvLines());
  lines.push("");
  lines.push(
    ...notificationEnvLines(
      secrets.notificationTokenEncryptionKey ?? ENV_PLACEHOLDERS.NOTIFICATION_TOKEN_ENCRYPTION_KEY,
    ),
  );
  lines.push("");
  lines.push(...jobsEnvLines());
  lines.push("");
  if (audience.hasHarness) {
    lines.push(
      ...harnessEnvLines(
        secrets.harnessInternalAuthSecret ?? ENV_PLACEHOLDERS.HARNESS_INTERNAL_AUTH_SECRET,
        audience,
      ),
    );
    lines.push("");
  }
  lines.push(`# Runtime ${effectiveRuntime}`);
  lines.push(`RUNTIME=${effectiveRuntime}`);
  lines.push("");
  return lines.join("\n");
}

export function filteredEnvExample(
  projectName: string,
  _secrets: RootSecrets,
  selectedBilling: BillingProviderName[],
  includeResend: boolean,
  runtime: string,
  mode: EnvMode = "monorepo",
  database: "postgres" | "convex" | "none" | string = "postgres",
  audience: EnvAudience = { framework: "nextjs", hasMobile: false },
): TemplateFile {
  const content = envExampleContent(
    projectName,
    selectedBilling,
    includeResend,
    runtime,
    mode,
    database,
    audience,
  );
  return file(".env.example", content);
}

export function filteredEnvLocal(
  projectName: string,
  secrets: RootSecrets,
  selectedBilling: BillingProviderName[],
  runtime = "bun",
  mode: EnvMode = "monorepo",
  database: "postgres" | "convex" | "none" | string = "postgres",
  audience: EnvAudience = { framework: "nextjs", hasMobile: false },
  includeResend = true,
): TemplateFile {
  const lines: string[] = [];
  lines.push(...coreEnvLocalLines(projectName, secrets, database, audience));
  lines.push("");
  if (includeResend) lines.push(...resendLocalLines(projectName, secrets));
  if (billingEnabled(audience)) {
    lines.push(...billingEnvLocalLinesFiltered(secrets, selectedBilling, audience));
  }
  if (capabilitySelected(audience, "analytics") || capabilitySelected(audience, "featureFlags")) {
    lines.push(...analyticsEnvLines(audience));
  }
  lines.push("");
  if (cacheEnabled(audience)) {
    lines.push(...cacheEnvLocalLines());
    lines.push("");
  }
  if (capabilitySelected(audience, "storage") || capabilitySelected(audience, "messaging")) {
    lines.push(...storageEnvLines());
    lines.push("");
  }
  if (capabilitySelected(audience, "notifications")) {
    lines.push(
      ...notificationEnvLines(
        secrets.notificationTokenEncryptionKey ??
          ENV_PLACEHOLDERS.NOTIFICATION_TOKEN_ENCRYPTION_KEY,
      ),
    );
    lines.push("");
  }
  if (capabilitySelected(audience, "jobs")) {
    lines.push(...jobsEnvLines());
    lines.push("");
  }
  if (audience.hasHarness) {
    lines.push(
      ...harnessEnvLines(
        secrets.harnessInternalAuthSecret ?? ENV_PLACEHOLDERS.HARNESS_INTERNAL_AUTH_SECRET,
        audience,
      ),
    );
    lines.push("");
  }
  if (mode === "monorepo") {
    lines.push("# oRPC contract-first, single port 3000");
    lines.push("");
  }
  lines.push(`# Runtime ${runtime} — ${mode} mode`);
  lines.push(`RUNTIME=${runtime}`);
  lines.push("");
  return file(".env.local", lines.join("\n"));
}

/**
 * Drop client analytics variables when the analytics capability is not
 * selected. Feature flags share the PostHog key, but the generated client
 * analytics entrypoints only exist when analytics is selected; every env file
 * audience is stripped the same way so apps never disagree.
 */
export function stripClientAnalyticsEnv(content: string): string {
  return content
    .split(/\r?\n/)
    .filter((line) => {
      const name = line.split("=", 1)[0] ?? "";
      return (
        !/^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_)POSTHOG_/.test(name) &&
        !/^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_)?ANALYTICS_DISABLED$/.test(name)
      );
    })
    .join("\n");
}

/**
 * App-local `.env.local` for one app audience.
 *
 * Next/Expo load this file inside the app workspace, so it must contain only
 * that app's client-safe public values. Server secrets, database credentials
 * and cross-app configuration stay in the root `.env.local`, which the root
 * scripts load first and child processes inherit. Cloudflare callers do not use
 * this helper: the Worker wrapper requires root and `apps/web` `.dev.vars` maps
 * to be identical.
 */
export function filteredEnvLocalPublic(
  projectName: string,
  secrets: RootSecrets,
  selectedBilling: BillingProviderName[],
  runtime = "bun",
  mode: EnvMode = "monorepo",
  database: "postgres" | "convex" | "none" | string = "postgres",
  audience: EnvAudience = { framework: "nextjs", hasMobile: false },
): TemplateFile {
  const full = filteredEnvLocal(
    projectName,
    secrets,
    selectedBilling,
    runtime,
    mode,
    database,
    audience,
    false,
  );
  const prefixes = publicPrefixes(audience);
  const publicLines = full.content.split(/\r?\n/).filter((line) => {
    const name = line.split("=", 1)[0] ?? "";
    return prefixes.some((prefix) => name.startsWith(prefix));
  });
  const header = [
    "# Client-safe public environment for this app.",
    "# Server secrets, database credentials and shared configuration live in the root .env.local.",
    "# Only values inlined into this app's client bundle belong here.",
  ];
  return file(".env.local", [...header, ...publicLines, ""].join("\n"));
}
