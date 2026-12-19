/**
 * Database isolation: persistence is reached through adapters, never from
 * presentation, shared contracts, domain policy, or arbitrary module files.
 */

import type { ArchitectureFinding } from "../types.js";
import { DATABASE_PACKAGES } from "../constants.js";
import { classificationPath, getBasePackage } from "../utils.js";
import { moduleFromPath } from "./module-path.js";
import { getLayerFromFilePath } from "./layer-policy.js";

function importsDatabase(imp: string, target: string): boolean {
  return (
    DATABASE_PACKAGES.has(imp) ||
    DATABASE_PACKAGES.has(getBasePackage(imp)) ||
    /(?:^|\/)packages\/database(?:\/|$)/.test(target) ||
    /(?:^|\/)src\/server\/(?:db|database)(?:\/|$)/.test(target)
  );
}

export function checkDatabaseIsolation(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  resolvedTarget?: string,
): void {
  // Classification paths are case-folded; the reported `file` keeps its casing.
  const normalizedFile = classificationPath(file);
  const target = resolvedTarget ? classificationPath(resolvedTarget) : "";
  if (!importsDatabase(imp, target)) return;
  // Tooling configuration (e.g. drizzle.config.ts) declares migrations; it is
  // not a runtime persistence boundary.
  if (/(?:^|\/)[^/]+\.config\.[cm]?[jt]s$/.test(normalizedFile)) return;

  const module = moduleFromPath(normalizedFile);
  if (module) {
    if (module.relativePath.startsWith("infrastructure/database/")) return;
    findings.push({
      id: "database-import-outside-infrastructure",
      severity: "HIGH",
      message: `Module ${module.name} imports database package outside infrastructure/database: ${imp}`,
      file,
      rule: "database-isolation",
    });
    return;
  }

  const sourceLayer = getLayerFromFilePath(normalizedFile)?.name;
  if (sourceLayer === "Domain") {
    findings.push({
      id: "database-import-outside-infrastructure",
      severity: "HIGH",
      message: `Domain code must not depend on persistence implementations: ${imp}`,
      file,
      rule: "database-isolation",
    });
    return;
  }

  // The database package/directory is the persistence implementation itself.
  if (/(?:^|\/)(?:packages\/database|src\/server\/db)(?:\/|$)/.test(normalizedFile)) return;

  // Server boundaries and their adapters may reach persistence through an
  // application-owned repository. UI, Supporting and unclassified files may not.
  if (sourceLayer === "Transport" || sourceLayer === "Application" || sourceLayer === "Vendors") {
    return;
  }

  findings.push({
    id: "database-import-outside-infrastructure",
    severity: "HIGH",
    message: `${sourceLayer ?? "Unclassified"} code must not import persistence directly: ${imp} - use an application adapter`,
    file,
    rule: "database-isolation",
  });
}
