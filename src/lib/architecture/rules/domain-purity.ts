/**
 * Domain purity: the domain layer must not depend on frameworks, server
 * environment entrypoints, or filesystem/process builtins.
 */

import type { ArchitectureFinding } from "../types.js";
import { getLayerFromFilePath } from "./layer-policy.js";
import { isFrameworkDependency } from "./framework-dependencies.js";

const SERVER_ENVIRONMENT = /(?:^|\/)(?:config|env)\/server(?:\.[cm]?[jt]sx?)?$/;
const FILESYSTEM_PROCESS_BUILTINS = new Set([
  "fs",
  "fs/promises",
  "child_process",
  "process",
  "worker_threads",
]);

function isServerEnvironmentImport(specifier: string, resolvedTarget?: string): boolean {
  const normalized = specifier.replace(/\\/g, "/");
  if (normalized === "@repo/config/server") return true;
  if (SERVER_ENVIRONMENT.test(normalized)) return true;
  return SERVER_ENVIRONMENT.test(resolvedTarget?.replace(/\\/g, "/") ?? "");
}

function isFilesystemOrProcessBuiltin(specifier: string): boolean {
  const normalized = specifier.replace(/\\/g, "/");
  return FILESYSTEM_PROCESS_BUILTINS.has(normalized.replace(/^(?:node|bun):/, ""));
}

export function checkDomainLayer(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  resolvedTarget?: string,
): void {
  if (getLayerFromFilePath(file)?.name !== "Domain") return;
  if (isFrameworkDependency(imp)) {
    findings.push({
      id: "domain-imports-framework",
      severity: "HIGH",
      message: `Domain layer imports framework package: ${imp}`,
      file,
      rule: "domain-purity",
    });
  }
  if (isServerEnvironmentImport(imp, resolvedTarget)) {
    findings.push({
      id: "domain-imports-server-environment",
      severity: "HIGH",
      message: `Domain layer imports a server environment entrypoint: ${imp}`,
      file,
      rule: "domain-purity",
    });
  }
  if (isFilesystemOrProcessBuiltin(imp)) {
    findings.push({
      id: "domain-imports-platform-io",
      severity: "HIGH",
      message: `Domain layer imports a filesystem/process builtin: ${imp}`,
      file,
      rule: "domain-purity",
    });
  }
}
