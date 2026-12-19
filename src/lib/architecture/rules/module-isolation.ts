/**
 * Module isolation and privacy. Modules must not import each other directly,
 * and no importer (app, service, adapter) may reach inside a module's private
 * tree: the module entrypoint is the only public surface.
 */

import { dirname, resolve } from "node:path";
import type { ArchitectureFinding, PackageInfo } from "../types.js";
import { classificationPath } from "../utils.js";
import { moduleFromImport, moduleFromPath } from "./module-path.js";

export function checkModuleToModule(
  findings: ArchitectureFinding[],
  file: string,
  absFile: string,
  imp: string,
  _pkg: PackageInfo | undefined,
  resolvedTarget?: string,
): void {
  const current = moduleFromPath(file);
  const targetPath = resolvedTarget ?? (imp.startsWith(".") ? resolve(dirname(absFile), imp) : "");
  if (!current) {
    // Tests are not runtime dependency edges; a module's own suite may exercise
    // its internals.
    if (isTestFile(file)) return;
    // Privacy applies to every importer. Apps and services may use a module's
    // public entrypoint, never its infrastructure/application/domain internals.
    const target = moduleInternalTarget(imp, targetPath);
    if (target) {
      findings.push({
        id: "module-private-import",
        severity: "HIGH",
        message: `Module privacy: import reaches inside module ${target}: ${imp} - use the module's public entrypoint`,
        file,
        rule: "module-isolation",
      });
    }
    return;
  }
  if (importsModulesRootBarrel(imp, targetPath)) {
    findings.push({
      id: "module-to-module-import",
      severity: "HIGH",
      message: `Module ${current.name} imports the modules root barrel, bypassing module isolation: ${imp}`,
      file,
      rule: "module-isolation",
    });
    return;
  }
  const targetName = moduleFromPath(targetPath)?.name ?? moduleFromImport(imp);
  if (!targetName || targetName === current.name) return;
  findings.push({
    id: "module-to-module-import",
    severity: "HIGH",
    message: `Module ${current.name} imports another module ${targetName}: ${imp}`,
    file,
    rule: "module-isolation",
  });
}

function isTestFile(file: string): boolean {
  return /(?:^|\/)(?:__tests__|tests?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(
    file.replace(/\\/g, "/"),
  );
}

function moduleInternalTarget(imp: string, targetPath: string): string | null {
  const viaPath = moduleFromPath(targetPath);
  if (viaPath) {
    return viaPath.relativePath && !/^index\.[cm]?[jt]sx?$/.test(viaPath.relativePath)
      ? viaPath.name
      : null;
  }
  const match = /^@(?:repo\/modules|\/server\/modules)\/([a-z0-9-]+)\/(.+)$/.exec(
    imp.replace(/\\/g, "/"),
  );
  if (!match) return null;
  const rest = match[2] ?? "";
  return /^index(?:\.[cm]?[jt]sx?)?$/.test(rest) ? null : (match[1] ?? null);
}

function importsModulesRootBarrel(specifier: string, targetPath: string): boolean {
  const normalized = classificationPath(specifier);
  if (/^@(?:repo\/modules|\/server\/modules)(?:\/index)?\/?$/.test(normalized)) return true;
  return /(?:^|\/)(?:packages\/modules\/src|src\/server\/modules)\/index\.[cm]?[jt]sx?$/.test(
    classificationPath(targetPath),
  );
}
