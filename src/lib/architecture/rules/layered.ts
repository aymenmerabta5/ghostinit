/**
 * Six-layer dependency evaluation over a single resolved edge.
 *
 * The policy matrix and classifiers live in layer-policy.ts. This module owns
 * diagnostics and platform presentation boundaries.
 */

import type { ArchitectureFinding, ImportKind, LayerInfo } from "../types.js";
import { classificationPath, getBasePackage } from "../utils.js";
import { isBrowserSafeAuthClientImport } from "./client-boundary.js";
import {
  isFeatureDataAdapterFile,
  isFeatureFile,
  isFeatureProviderViewFile,
  isVendorDirectImport,
} from "./vendor.js";
import {
  getLayerFromFilePath,
  getLayerFromImport,
  isLayerEdgeAllowed,
  type ArchitectureLayer,
} from "./layer-policy.js";

export { getLayerFromFilePath, getLayerFromImport, isLayerEdgeAllowed } from "./layer-policy.js";

/**
 * `Supporting` holds both framework-neutral infrastructure (kernel, config,
 * database, builtins) and shared presentation (packages/ui). Domain policy may
 * only depend on the former, and infrastructure may not depend on the latter.
 */
const PRESENTATION_SUPPORTING_PACKAGES = /* @__PURE__ */ new Set(["@repo/ui"]);

export function isPresentationSupportingTarget(
  specifier: string,
  resolvedTarget?: string,
): boolean {
  const imp = specifier.replace(/\\/g, "/");
  if (PRESENTATION_SUPPORTING_PACKAGES.has(getBasePackage(imp))) return true;
  return /(?:^|\/)packages\/ui(?:\/|$)/.test(resolvedTarget?.replace(/\\/g, "/") ?? "");
}

function isPresentationSupportingFile(file: string): boolean {
  return /(?:^|\/)packages\/ui(?:\/|$)/.test(classificationPath(file));
}

/** Fail closed when an owned source file has no explicit architecture layer. */
export function checkLayerCoverage(findings: ArchitectureFinding[], file: string): void {
  if (getLayerFromFilePath(file)) return;
  findings.push({
    id: "unclassified-source-layer",
    severity: "HIGH",
    message:
      "Owned source file has no architecture layer; classify it in layer-policy.ts or add a reviewed allowlist entry.",
    file,
    rule: "layered-dependency",
  });
}

export function checkLayeredDependency(
  findings: ArchitectureFinding[],
  file: string,
  _absFile: string,
  specifier: string,
  resolvedTarget?: string,
  importKind?: ImportKind,
  typeOnly = false,
): void {
  const sourceLayer = getLayerFromFilePath(file);
  if (!sourceLayer) return;
  const targetLayer = getLayerFromImport(specifier, resolvedTarget);
  const imp = specifier.replace(/\\/g, "/");
  const resolved = resolvedTarget ? classificationPath(resolvedTarget) : undefined;
  // These generated client contracts carry function references and erased DTOs.
  // Backend files and similarly named nested trees retain their normal restrictions.
  if (
    isFeatureFile(file) &&
    ((isFeatureDataAdapterFile(file) && resolved === "convex/_generated/api.js") ||
      // `resolved` is case-folded, so the camelCase generated name is folded too.
      (typeOnly && resolved === "convex/_generated/datamodel.d.ts"))
  )
    return;

  if (isFeatureFile(file) && isForbiddenFeatureDependency(imp, targetLayer, resolvedTarget)) {
    findings.push({
      id: "feature-imports-server-layer",
      severity: "HIGH",
      message: `Feature presentation must not import a domain, server, database, provider, or vendor dependency directly: ${specifier}`,
      file,
      rule: "feature-layer-isolation",
    });
    return;
  }

  if (!targetLayer) return;

  // `Supporting` is infrastructure plus shared presentation. Only UI renders
  // presentation; every non-UI layer (Domain, Application, Transport, Vendors,
  // and non-UI Supporting infrastructure) may consume infrastructure but not
  // shared presentation. The presentation package itself may compose it.
  if (
    targetLayer.name === "Supporting" &&
    isPresentationSupportingTarget(imp, resolvedTarget) &&
    sourceLayer.name !== "UI" &&
    !(sourceLayer.name === "Supporting" && isPresentationSupportingFile(file))
  ) {
    findings.push({
      id: "layered-dependency-violation",
      severity: "HIGH",
      message: `Layer violation: ${sourceLayer.name} may not import shared presentation: ${specifier}`,
      file,
      rule: "layered-dependency",
    });
    return;
  }

  if (
    isDesktopRenderer(file) &&
    sourceLayer.name === "UI" &&
    (targetLayer.name === "Domain" ||
      targetLayer.name === "Application" ||
      targetLayer.name === "Vendors")
  ) {
    findings.push({
      id: targetLayer.name === "Vendors" ? "desktop-imports-vendor" : "ui-imports-capabilities",
      severity: "HIGH",
      message: `Desktop renderer must use the typed transport instead of importing ${targetLayer.name} directly: ${specifier}`,
      file,
      rule:
        targetLayer.name === "Vendors" ? "desktop-vendor-isolation" : "ui-capabilities-isolation",
    });
    return;
  }

  if (
    !isLayerEdgeAllowed(
      sourceLayer.name as ArchitectureLayer,
      targetLayer.name as ArchitectureLayer,
    )
  ) {
    findings.push({
      id: "layered-dependency-violation",
      severity: "HIGH",
      message: `Layer violation: ${sourceLayer.name} may not import ${targetLayer.name}: ${specifier}${importKind ? ` (${importKind})` : ""}`,
      file,
      rule: "layered-dependency",
    });
  }
}

function isDesktopRenderer(file: string): boolean {
  const normalized = `/${classificationPath(file).replace(/^\/+/, "")}`;
  return (
    /\/apps\/desktop\/src\/renderer\//.test(normalized) || normalized.startsWith("/src/renderer/")
  );
}

function isForbiddenFeatureDependency(
  specifier: string,
  targetLayer: LayerInfo | null,
  resolvedTarget?: string,
): boolean {
  // Browser-safe auth clients are UI-grade transports, not server layers. The
  // client-boundary rule already exempts them; the feature rule must agree.
  if (isBrowserSafeAuthClientImport(specifier)) return false;
  const base = specifier.startsWith("@")
    ? specifier.split("/").slice(0, 2).join("/")
    : specifier.split("/")[0];
  const serverPackages = new Set([
    "@repo/api",
    "@repo/auth",
    "@repo/billing",
    "@repo/core",
    "@repo/database",
    "@repo/email",
    "@repo/modules",
    "@repo/services",
    "@orpc/server",
    "@orpc/openapi",
    "drizzle-orm",
    "drizzle-kit",
    "pg",
    "server-only",
  ]);
  const resolved = resolvedTarget ? classificationPath(resolvedTarget) : "";
  return (
    targetLayer?.name === "Domain" ||
    targetLayer?.name === "Application" ||
    targetLayer?.name === "Vendors" ||
    serverPackages.has(base) ||
    specifier.startsWith("node:") ||
    specifier.startsWith("bun:") ||
    specifier === "next/headers" ||
    specifier === "next/server" ||
    /(?:^|\/)convex\/_generated\//.test(resolved) ||
    /(?:^|\/)(?:server|services|db|database)(?:\/|$)/.test(resolved) ||
    (/(?:^|\/)providers(?:\/|$)/.test(resolved) && !isFeatureProviderViewFile(resolvedTarget)) ||
    isVendorDirectImport(specifier)
  );
}
