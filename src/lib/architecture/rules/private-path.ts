/**
 * Private path guard: flags imports crossing into /private/ or /_/ boundaries.
 */

import type { ArchitectureFinding } from "../types.js";
import { classificationPath } from "../utils.js";

/**
 * Returns the private boundary a path belongs to, for example `src/private/`.
 * Modules already inside that boundary may import their own siblings.
 */
function privateBoundary(path: string | undefined): string | undefined {
  if (!path) return undefined;
  // Case-folded like resolution on Windows: `src/Private/` is the same boundary
  // as `src/private/`, so a differently-cased import cannot cross it silently.
  const normalized = classificationPath(path);
  const match = /(?:^|\/)(?:private|_)(?:\/|$)/.exec(normalized);
  return match ? normalized.slice(0, match.index + match[0].length) : undefined;
}

export function checkPrivatePath(
  findings: ArchitectureFinding[],
  file: string,
  imp: string,
  resolvedTarget?: string,
): void {
  // The resolved file is authoritative when available; a relative specifier's
  // own segments cannot be compared with a project-relative importer path.
  const targetBoundary = privateBoundary(resolvedTarget ?? imp);
  if (!targetBoundary) return;
  if (privateBoundary(file) === targetBoundary) return;
  findings.push({
    id: "private-path-import",
    // A private path is a privacy boundary: crossing it must block the gate
    // like other module-boundary violations, not only warn.
    severity: "HIGH",
    message: `Import references a private path: ${imp}`,
    file,
    rule: "private-paths",
  });
}
