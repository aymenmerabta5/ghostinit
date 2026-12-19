/**
 * Application purity rule: application layer must not import framework packages.
 */

import type { ArchitectureFinding } from "../types.js";
import { getBasePackage, isRequestApplicationCompositionRoot } from "../utils.js";
import { getLayerFromFilePath } from "./layer-policy.js";
import { isClientFrameworkDependency, isFrameworkDependency } from "./framework-dependencies.js";

/**
 * Adapter-owned framework SDKs. Outside the explicit application service tree
 * they belong to persistence/auth adapters (database isolation and capability
 * isolation own their placement); the application facade contract inside
 * `/application/` keeps the strict rule.
 */
const ADAPTER_FRAMEWORKS = /* @__PURE__ */ new Set([
  "better-auth",
  "@convex-dev/better-auth",
  "drizzle-kit",
  "drizzle-orm",
  "pg",
]);

/**
 * Vendor subpaths that are platform contracts rather than client runtimes:
 * Convex's server adapter and its pure validator module (shared by schema,
 * adapters, and UI). Client bindings such as convex/react stay restricted.
 */
const ADAPTER_CONTRACTS = /* @__PURE__ */ new Set(["convex/server", "convex/values"]);

export function checkApplicationLayer(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  typeOnly = false,
): void {
  // Purity follows the layer classifier, not one directory spelling: every
  // Application-classified file is covered, including services/identity/
  // service.ts and `applications/` plural trees.
  if (getLayerFromFilePath(file)?.name !== "Application") return;
  const base = getBasePackage(imp);
  const requestCompositionRoot = isRequestApplicationCompositionRoot(file);
  // Concrete request composition may use persistence drivers, while the facade
  // and adapters remain framework-neutral. HTTP/RPC and UI frameworks are never
  // admitted here.
  if (requestCompositionRoot && new Set(["drizzle-orm", "pg"]).has(base)) return;
  // React Email renders server-side templates: React is the rendering adapter
  // here, not a UI runtime that owns presentation state.
  if (
    /(?:^|\/)(?:packages\/email|src\/server\/email|apps\/[^/]+\/src\/server\/email)\//.test(
      file.replace(/\\/g, "/"),
    ) &&
    (base === "react" || base === "react-dom")
  )
    return;
  // Next's server primitives are classified Supporting platform infrastructure
  // (route handlers and application services both consume them); the explicit
  // application service tree keeps the stricter facade contract.
  const nextServerPrimitive = imp === "next/server" || imp === "next/headers";
  if (
    !/\/application\//.test(file) &&
    (ADAPTER_FRAMEWORKS.has(base) || ADAPTER_CONTRACTS.has(imp) || nextServerPrimitive)
  )
    return;
  // Native/client bindings are runtime frameworks, exactly like Domain treats
  // them. A type-only import of their types is erased and is how a server
  // adapter legally names its client contract (e.g. Convex auth server types).
  if (typeOnly && isClientFrameworkDependency(base)) return;
  if (isFrameworkDependency(imp)) {
    findings.push({
      id: "application-imports-framework",
      severity: "HIGH",
      message: `Application layer imports framework package: ${imp}`,
      file,
      rule: "application-purity",
    });
  }
}
