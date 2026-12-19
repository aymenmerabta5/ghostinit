/**
 * Vendor isolation: billing SDKs and provider implementations stay inside the
 * provider adapters or the audited server webhook boundary. The rule applies to
 * every layer, and resolved targets are checked so relative paths cannot evade.
 */

import type { ArchitectureFinding } from "../types.js";
import { classificationPath, getBasePackage } from "../utils.js";

const FEATURE_REMOTE_PACKAGES = new Set([
  "@apollo/client",
  "@tanstack/react-query",
  "axios",
  "better-auth",
  "convex",
  "graphql-request",
  "got",
  "ky",
  "swr",
  "undici",
  "urql",
]);

/**
 * The reviewed browser-only Paddle transport seam, never a feature/vendor bypass.
 * This exact function is serialized into generated lint scripts, so it must stay
 * self-contained: inline normalization, no imports or host helpers.
 */
export function isPaddleBrowserAdapterFile(file: string): boolean {
  return /^(?:apps\/web\/)?src\/adapters\/billing\/paddle\.[cm]?[jt]s$/.test(
    file.replaceAll("\\", "/").toLowerCase().replace(/^\/+/, ""),
  );
}

/** A generated feature is presentation code, regardless of the app or framework. */
export function isFeatureFile(file: string): boolean {
  const normalized = classificationPath(file);
  if (/(?:^|\/)(?:packages|tooling)\/[^/]+\/src\/features(?:\/|$)/.test(normalized)) {
    return false;
  }
  return /(?:^|\/)(?:apps\/[^/]+\/)?src\/(?:renderer\/)?features\/[^/]+(?:\/|$)/.test(normalized);
}

/** Components are the prop-driven/presentational edge of a generated feature. */
export function isFeatureComponentFile(file: string): boolean {
  const normalized = classificationPath(file);
  return (
    isFeatureFile(normalized) &&
    /(?:^|\/)src\/(?:renderer\/)?features\/[^/]+\/components\//.test(normalized)
  );
}

/** A provider-named folder cannot turn a feature's checked JSX views into vendors. */
export function isFeatureProviderViewFile(file: string | undefined): boolean {
  return typeof file === "string" && isFeatureComponentFile(file) && /\.[jt]sx$/.test(file);
}

/** Only these feature-root modules own remote-state adapter imports. */
export function isFeatureDataAdapterFile(file: string): boolean {
  const normalized = classificationPath(file);
  return (
    isFeatureFile(normalized) &&
    /(?:^|\/)src\/(?:renderer\/)?features\/[^/]+\/(?:queries|mutations)\.[cm]?[jt]sx?$/.test(
      normalized,
    )
  );
}

export function isFeatureRemoteAdapterImport(imp: string): boolean {
  const normalized = imp.replace(/\\/g, "/");
  const base = getBasePackage(normalized);
  // `convex/values` is the pure validator module shared by schema and UI code;
  // it opens no remote connection and must not force feature files into the
  // queries/mutations adapter.
  if (base === "convex" && /^convex\/values(?:\/|$)/.test(normalized)) return false;
  return (
    FEATURE_REMOTE_PACKAGES.has(base) ||
    normalized.startsWith("@orpc/") ||
    /(?:^|\/)lib\/(?:orpc|auth-client|realtime|server-functions)(?:\.[cm]?[jt]sx?)?$/.test(
      normalized,
    ) ||
    normalized.includes("convex/_generated/api")
  );
}

export function isVendorDirectImport(imp: string): boolean {
  // Provider path segments are matched case-insensitively: the Windows resolver
  // reaches the same directory through any casing.
  const folded = classificationPath(imp);
  // Check provider paths before local-alias exclusions. Otherwise an import such as
  // `@/server/billing/providers/stripe` would evade the boundary solely by using an alias.
  if (folded.includes("/billing/providers/") || folded.includes("billing/providers")) {
    return true;
  }
  if (folded.includes("@repo/billing") && folded.includes("providers")) return true;

  if (
    imp.startsWith(".") ||
    imp.startsWith("@/") ||
    imp.startsWith("~/") ||
    imp.startsWith("@repo/ui")
  ) {
    return false;
  }

  const base = getBasePackage(imp);
  if (base === "stripe" || imp === "stripe" || imp.startsWith("stripe/")) return true;
  if (imp.startsWith("@chargily") || base.startsWith("@chargily")) return true;
  if (imp.startsWith("@paddle") || base.startsWith("@paddle")) return true;
  if (imp.startsWith("@polar-sh") || base.startsWith("@polar-sh")) return true;
  return false;
}

/** Server provider SDKs, as opposed to internal provider modules or UI panels. */
export function isVendorSdkImport(imp: string): boolean {
  const normalized = imp.replace(/\\/g, "/");
  if (
    normalized.startsWith(".") ||
    normalized.startsWith("@/") ||
    normalized.startsWith("~/") ||
    normalized.startsWith("@repo/ui")
  ) {
    return false;
  }
  const base = getBasePackage(normalized);
  return (
    base === "stripe" ||
    base.startsWith("@chargily") ||
    base.startsWith("@paddle") ||
    base.startsWith("@polar-sh")
  );
}

function isProviderImportSpecifier(imp: string): boolean {
  const normalized = classificationPath(imp);
  return (
    normalized.includes("/billing/providers/") ||
    normalized.startsWith("@repo/billing/providers") ||
    normalized.startsWith("@/server/billing/providers")
  );
}

function isProviderImplementationPath(path: string | undefined): boolean {
  const normalized = path ? classificationPath(path) : "";
  return (
    /(?:^|\/)billing\/src\/providers\//.test(normalized) ||
    /(?:^|\/)(?:server\/)?billing\/providers\//.test(normalized)
  );
}

function isBillingOwnedFile(file: string): boolean {
  return /(?:^|\/)(?:packages\/billing|src\/server\/billing)\//.test(classificationPath(file));
}

function isWebhookBoundaryFile(file: string): boolean {
  const normalized = classificationPath(file);
  return (
    /(?:^|\/)src\/server\/http\/webhooks\/[^/]+\.server\.[cm]?[jt]s$/.test(normalized) ||
    /(?:^|\/)(?:app|routes)\/api\/webhooks\/[^/]+\/(?:route|index)\.[cm]?[jt]sx?$/.test(
      normalized,
    ) ||
    /(?:^|\/)routes\/api\/webhooks\/[^/]+\.[cm]?[jt]sx?$/.test(normalized)
  );
}

const PROVIDER_FAMILIES: ReadonlyArray<readonly [prefix: string, provider: string]> = [
  ["stripe", "stripe"],
  ["@chargily", "chargily"],
  ["@paddle", "paddle"],
  ["@polar-sh", "polar"],
];

/** Provider whose SDK family a specifier belongs to, if any. */
function providerForSdk(imp: string): string | undefined {
  const base = getBasePackage(imp.replace(/\\/g, "/"));
  return PROVIDER_FAMILIES.find(
    ([prefix]) => base === prefix || base.startsWith(`${prefix}/`),
  )?.[1];
}

/** Provider named by a concrete provider implementation path. */
function providerForPath(path: string | undefined): string | undefined {
  if (!path) return undefined;
  return /(?:^|\/)(?:server\/)?billing\/(?:src\/)?providers\/(stripe|chargily|paddle|polar)(?:\/|\.|$)/.exec(
    classificationPath(path),
  )?.[1];
}

function isOwnProviderSdkImport(file: string, imp: string): boolean {
  const fileProvider = providerForPath(file);
  const sdkProvider = providerForSdk(imp);
  // Unknown provider segments keep the established path-level exemption; a
  // known adapter may only use its own provider's SDK.
  return !fileProvider || !sdkProvider || fileProvider === sdkProvider;
}

export function checkVendorIsolation(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  resolvedTarget?: string,
): void {
  const normalizedFile = classificationPath(file);
  const sdkImport = isVendorSdkImport(imp);
  const providerImport =
    isProviderImplementationPath(resolvedTarget) || isProviderImportSpecifier(imp);
  if (!sdkImport && !providerImport) return;

  if (
    sdkImport &&
    isPaddleBrowserAdapterFile(normalizedFile) &&
    getBasePackage(imp) === "@paddle/paddle-js"
  ) {
    return;
  }
  if (isWebhookBoundaryFile(normalizedFile)) return;
  if (
    sdkImport &&
    isProviderImplementationPath(normalizedFile) &&
    isOwnProviderSdkImport(normalizedFile, imp)
  )
    return;
  // The billing package composes its own provider adapters.
  if (providerImport && isBillingOwnedFile(normalizedFile)) return;

  findings.push({
    id: "ui-imports-vendor",
    severity: "HIGH",
    message: `${
      sdkImport ? "Vendor SDK" : "Provider implementation"
    } imported outside the provider adapter or audited webhook boundary: ${imp} - use the typed transport or an application-owned adapter instead`,
    file,
    rule: "vendor-isolation",
  });
}
