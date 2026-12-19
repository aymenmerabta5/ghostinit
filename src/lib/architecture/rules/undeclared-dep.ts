/**
 * Dependency declaration: all imported packages must be declared in package.json.
 */

import { builtinModules } from "node:module";
import { isAbsolute, relative, resolve } from "node:path";
import type { ArchitectureFinding, PackageInfo } from "../types.js";
import { getBasePackage } from "../utils.js";

const BUILTINS = new Set([...builtinModules, ...builtinModules.map((name) => `node:${name}`)]);

/** tsconfig `paths` aliases that resolve inside the package, not to node_modules. */
function isPathAlias(imp: string): boolean {
  return imp.startsWith("@/") || imp.startsWith("~/");
}

/** Deepest workspace package containing an absolute target path. */
function owningPackage(
  absoluteTarget: string,
  packageByDir: Map<string, PackageInfo>,
): PackageInfo | undefined {
  return [...packageByDir.values()]
    .filter((candidate) => {
      const rel = relative(candidate.dir, absoluteTarget);
      return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
    })
    .toSorted((left, right) => right.dir.length - left.dir.length)[0];
}

export async function checkUndeclaredDependency(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  pkg: PackageInfo | undefined,
  packageByDir: Map<string, PackageInfo>,
  resolvedTarget?: string,
  projectRoot?: string,
): Promise<void> {
  if (!pkg) return;
  if (BUILTINS.has(imp) || imp === "bun" || imp.startsWith("bun:")) return;
  // `@/*` and `~/*` are tsconfig path aliases pointing back into the package's own
  // source, not npm packages. Treating them as external produced a spurious
  // "undeclared dependency @/components" on every app file that uses the alias.
  if (isPathAlias(imp)) return;
  // `#foo` is a package-internal subpath import (package.json `imports`), not an
  // npm package name. The resolver owns its target; it is never a dependency.
  if (imp.startsWith("#")) return;
  if (!imp.startsWith("@repo/") && !imp.startsWith(".")) {
    const base = getBasePackage(imp);
    if (!pkg.dependencies.has(base) && !base.startsWith("@types/")) {
      findings.push({
        id: "undeclared-dependency",
        // A phantom dependency is a correctness boundary: it only works while
        // another package happens to hoist it into node_modules.
        severity: "HIGH",
        message: `Package ${pkg.name} imports undeclared dependency ${base}`,
        file,
        rule: "dependency-declaration",
      });
    }
  }
  if (imp.startsWith("@repo/")) {
    const targetName = imp.split("/").slice(0, 2).join("/");
    const target = Array.from(packageByDir.values()).find((p) => p.name === targetName);
    if (target?.name === pkg.name) return;
    if (target && !pkg.dependencies.has(target.name)) {
      findings.push({
        id: "undeclared-workspace-dependency",
        severity: "HIGH",
        message: `Package ${pkg.name} imports workspace package ${target.name} without declaring it`,
        file,
        rule: "dependency-declaration",
      });
    }
    return;
  }
  // A relative import that resolves into another workspace package is the same
  // boundary: it only works because the filesystem layout leaks it.
  if (imp.startsWith(".") && resolvedTarget && projectRoot) {
    const target = owningPackage(resolve(projectRoot, resolvedTarget), packageByDir);
    if (!target || target.name === pkg.name) return;
    // The workspace root is not an installable dependency; generated apps and
    // packages legitimately reach its shared Convex protocol by relative path.
    if (relative(projectRoot, target.dir) === "") return;
    if (!pkg.dependencies.has(target.name)) {
      findings.push({
        id: "undeclared-workspace-dependency",
        severity: "HIGH",
        message: `Package ${pkg.name} imports workspace package ${target.name} without declaring it`,
        file,
        rule: "dependency-declaration",
      });
    }
  }
}
