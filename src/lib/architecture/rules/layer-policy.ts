/**
 * Versioned six-layer policy. Classification and allowed edges live together so
 * file-backed and package-backed imports cannot silently use different rules.
 */

import { builtinModules } from "node:module";
import type { LayerInfo } from "../types.js";
import { classificationPath, getBasePackage } from "../utils.js";
import { isPaddleBrowserAdapterFile, isVendorDirectImport } from "./vendor.js";
import { isFrontendIdentityModelFile } from "../frontend/classify.js";

export type ArchitectureLayer =
  | "UI"
  | "Transport"
  | "Domain"
  | "Application"
  | "Vendors"
  | "Supporting";

export const ARCHITECTURE_POLICY_VERSION = 4;

/** Domain contracts are owned inward; application and provider adapters consume them. */
export const ALLOWED_LAYER_EDGES: Readonly<
  Record<ArchitectureLayer, ReadonlySet<ArchitectureLayer>>
> = {
  UI: new Set(["UI", "Transport", "Domain", "Application", "Vendors", "Supporting"]),
  Transport: new Set(["Transport", "Domain", "Application", "Vendors", "Supporting"]),
  Domain: new Set(["Domain", "Supporting"]),
  Application: new Set(["Domain", "Application", "Vendors", "Supporting"]),
  Vendors: new Set(["Domain", "Vendors", "Supporting"]),
  Supporting: new Set(["Supporting"]),
};

const LAYER_LEVEL: Record<ArchitectureLayer, number> = {
  UI: 1,
  Transport: 2,
  Domain: 3,
  Application: 4,
  Vendors: 5,
  Supporting: 6,
};

const BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((name) => `node:${name}`),
  "bun",
  "bun:test",
  "bun:sqlite",
]);

function layer(name: ArchitectureLayer): LayerInfo {
  return { name, level: LAYER_LEVEL[name] };
}

export function isLayerEdgeAllowed(source: ArchitectureLayer, target: ArchitectureLayer): boolean {
  return ALLOWED_LAYER_EDGES[source].has(target);
}

export function getLayerFromFilePath(path: string): LayerInfo | null {
  // Classification is case-insensitive like import resolution on Windows. The
  // reported path is never lowercased; only this matching copy is.
  const file = `/${classificationPath(path).replace(/^\/+/, "")}`;

  if (/\/packages\/auth\/src\/client\.[cm]?[jt]sx?$/.test(file)) return layer("UI");
  if (isPaddleBrowserAdapterFile(file)) return layer("Transport");
  if (isFrontendIdentityModelFile(file)) return layer("Supporting");
  if (/^\/(?:apps\/(?:web|mobile|desktop)\/)?src\/contracts(?:\/|$)/.test(file))
    return layer("Supporting");

  // Shared type declarations are contracts, not presentation. `src/types/**`
  // and `src/global.d.ts` previously fell through to the UI catch-all (or
  // nothing at all) purely because of their spelling.
  if (/^\/(?:apps\/[^/]+\/)?src\/types(?:\/|$)/.test(file)) return layer("Supporting");
  if (file.endsWith(".d.ts")) return layer("Supporting");

  // Tests exercise every layer and are not production dependency edges.
  if (/(?:^|\/)(?:__tests__|tests?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file))
    return layer("UI");

  // Project/framework configuration and root declarations are tooling, not app code.
  if (/(?:^|\/)[^/]+\.config\.[cm]?[jt]s$/.test(file)) return layer("Supporting");

  // Generated helper scripts and examples are tooling rather than runtime layers.
  if (/^\/(?:scripts|examples)(?:\/|$)/.test(file)) return layer("Supporting");

  // Native client adapters are typed transports. Classify them before the
  // generic `/adapters/` application rule and the enclosing app UI rule so
  // presentation can depend on the boundary without depending on its vendor.
  if (
    /\/apps\/desktop\/src\/renderer\/adapters(?:\/|$)/.test(file) ||
    /\/apps\/mobile\/src\/adapters(?:\/|$)/.test(file) ||
    file.startsWith("/src/renderer/adapters/") ||
    file.startsWith("/src/adapters/messaging/")
  ) {
    return layer("Transport");
  }

  // These exact client libraries own HTTP/WebSocket/auth transport. Their
  // historical `lib` location is not presentation ownership; treating them as
  // UI makes native transport adapters appear to depend upward on a route.
  if (
    /\/apps\/web\/src\/lib\/(?:orpc(?:\.server)?|server-functions|paddle-checkout-functions|api-contract)\.[cm]?[jt]sx?$/.test(
      file,
    ) ||
    /\/apps\/mobile\/src\/lib\/(?:auth-client|orpc|realtime|api-contract)\.[cm]?[jt]sx?$/.test(
      file,
    ) ||
    /\/apps\/desktop\/src\/renderer\/lib\/(?:auth|orpc|realtime|api-contract)\.[cm]?[jt]sx?$/.test(
      file,
    ) ||
    /^\/src\/lib\/(?:auth-client|orpc(?:\.server)?|realtime|server-functions|paddle-checkout-functions|api-contract)\.[cm]?[jt]sx?$/.test(
      file,
    ) ||
    /^\/src\/renderer\/lib\/(?:auth|orpc|realtime|api-contract)\.[cm]?[jt]sx?$/.test(file)
  ) {
    return layer("Transport");
  }

  // Single-mode src/lib is shared app support, not an unclassified escape
  // hatch. Browser i18n modules depend on the UI i18n runtime; route helpers
  // adapt the typed transport; every other helper is framework-neutral
  // supporting code. More specific rules above still win.
  if (/^\/src\/lib\/(?:i18n(?:\.server)?|translations)\.[cm]?[jt]sx?$/.test(file))
    return layer("UI");
  if (/^\/src\/lib\/protected-route\.[cm]?[jt]sx?$/.test(file)) return layer("Transport");
  if (file.startsWith("/src/lib/")) return layer("Supporting");

  // Translation catalogs are data consumed by both UI runtimes and pure
  // i18n models (single Expo `src/lib/i18n-model.ts` imports them). They are
  // not presentation, so they stay Supporting instead of inheriting the
  // enclosing i18n UI classification.
  if (/(?:^|\/)src\/i18n\/messages\/[^/]+\.json$/.test(file)) return layer("Supporting");

  // Explicit adapters must win over the enclosing API transport package.
  if (/\/packages\/api\/src\/adapters(?:\/|$)/.test(file)) return layer("Application");

  // Transport boundaries must win over their enclosing UI application.
  if (
    /\/packages\/api\//.test(file) ||
    /\/apps\/api\//.test(file) ||
    /\/(?:src\/)?app(?:\/[^/]+)*\/actions\.[cm]?[jt]sx?$/.test(file) ||
    /\/(?:src\/)?app\/api\//.test(file) ||
    /\/(?:src\/)?routes\/api(?:\/|\.)/.test(file) ||
    /\/src\/server\/api(?:\/|$)/.test(file) ||
    /\/src\/server\/http(?:\/|$)/.test(file) ||
    /\/(?:src\/)?server\/transport(?:\/|$)/.test(file) ||
    /\/src\/(?:main|preload)\.[cm]?[jt]s$/.test(file) ||
    // Custom Next HTTP server (single root entrypoint / monorepo app server).
    // It owns the HTTP + WebSocket upgrade boundary, not presentation.
    /^\/next-server\.[cm]?[jt]sx?$/.test(file) ||
    /\/apps\/web\/server\.[cm]?[jt]sx?$/.test(file)
  ) {
    return layer("Transport");
  }

  if (
    /\/billing\/(?:src\/)?providers\//.test(file) ||
    /\/src\/server\/billing\/providers\//.test(file) ||
    /\/vendors\//.test(file) ||
    file.startsWith("/convex/")
  ) {
    return layer("Vendors");
  }

  // Known supporting packages are infrastructure even when a nested directory
  // is named `domain` (packages/ui/src/domain/button.tsx is still shared UI).
  if (
    /\/packages\/(?:database|config|kernel|observability|contracts|shared|ui|typescript-config|realtime|storage|testing|workflows|analytics|cache|pdf)\//.test(
      file,
    ) ||
    /\/tooling\//.test(file) ||
    /\/src\/server\/(?:db|database|config|kernel|observability|analytics|posthog-server|cache|pdf|realtime|storage)(?:\/|$)/.test(
      file,
    )
  ) {
    return layer("Supporting");
  }

  // A `domain` path segment or file basename is domain code (orders/domain.ts),
  // in both module layouts and the core package.
  if (/(?:^|\/)domain(?:\/|\.)/.test(file) || /\/packages\/core\//.test(file)) {
    return layer("Domain");
  }

  if (
    /\/application\//.test(file) ||
    /\/adapters\//.test(file) ||
    /\/packages\/(?:services|modules|billing|email|auth|jobs-runtime)\//.test(file) ||
    /\/src\/server\/(?:services|modules|billing|auth)\//.test(file) ||
    /\/apps\/harness\//.test(file) ||
    file.startsWith("/agent/")
  ) {
    return layer("Application");
  }

  // Remaining single-mode server modules are application services/adapters.
  // Every generated server tree is classified so an unclassified file cannot
  // silently skip the layer rules.
  if (/\/src\/server\//.test(file)) return layer("Application");

  // Application-owned server helpers live inside the web app for framework
  // integration, but they are not UI. More specific API, provider, domain, and
  // supporting paths above retain their dedicated classifications.
  if (/\/apps\/(?:web|mobile|desktop)\/src\/server(?:\/|$)/.test(file)) {
    return layer("Application");
  }

  if (
    /\/apps\/(?:web|mobile|desktop)\//.test(file) ||
    /^\/(?:src\/(?:app|routes|renderer|components|features|hooks|i18n|platform)|app)\//.test(
      file,
    ) ||
    // Root-level single-mode entrypoints and framework glue (main, router, proxy, i18n).
    /^\/src\/[^/]+\.[cm]?[jt]sx?$/.test(file)
  ) {
    return layer("UI");
  }

  return null;
}

export function getLayerFromImport(specifier: string, resolvedPath?: string): LayerInfo | null {
  if (resolvedPath) {
    const resolvedLayer = getLayerFromFilePath(resolvedPath);
    if (resolvedLayer) return resolvedLayer;
  }

  const imp = specifier.replace(/\\/g, "/");
  const base = getBasePackage(imp);
  if (imp === "better-auth/react" || imp.startsWith("better-auth/client/")) {
    return layer("Vendors");
  }
  if (isVendorDirectImport(imp) || base === "better-auth") return layer("Vendors");
  if (BUILTINS.has(imp) || imp.startsWith("node:") || imp.startsWith("bun:")) {
    return layer("Supporting");
  }
  if (imp.startsWith("@repo/api") || imp.startsWith("@orpc/")) {
    return layer("Transport");
  }
  // Next's server primitives are platform infrastructure: route handlers and
  // application services both consume them. Application purity still rejects
  // them under an explicit application/ service tree.
  if (imp === "next/server" || imp === "next/headers") return layer("Supporting");
  if (imp.startsWith("@repo/modules") && imp.includes("/domain")) return layer("Domain");
  if (imp.startsWith("@repo/core") || imp.includes("/domain/")) return layer("Domain");
  if (imp.startsWith("@repo/billing") && imp.includes("/providers")) return layer("Vendors");
  if (imp.startsWith("@repo/services") || imp.startsWith("@repo/modules")) {
    return layer("Application");
  }
  if (imp.startsWith("@repo/jobs-runtime")) return layer("Application");
  if (imp.startsWith("@repo/billing") || imp.startsWith("@repo/email")) {
    return layer("Application");
  }
  if (
    /^@repo\/(?:database|config|kernel|observability|contracts|shared|ui|realtime|storage|testing|workflows|analytics|cache|pdf)(?:\/|$)/.test(
      imp,
    )
  ) {
    return layer("Supporting");
  }
  if (/^(?:drizzle-orm|drizzle-kit|pg)(?:\/|$)/.test(imp)) return layer("Supporting");
  return null;
}
