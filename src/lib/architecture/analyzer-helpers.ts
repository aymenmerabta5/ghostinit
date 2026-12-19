import { Buffer } from "node:buffer";
import { readFile, stat } from "node:fs/promises";
import type { ArchitectureFinding, ImportReference, ParsedFile } from "./types.js";
import type { ResolvedImport } from "./resolution/index.js";
import { classificationPath } from "./utils.js";

export const DEFAULT_MAX_SOURCE_FILE_BYTES = 4 * 1024 * 1024;
export const DEFAULT_MAX_TOTAL_SOURCE_BYTES = 256 * 1024 * 1024;

const SERVER_ONLY_PACKAGES = /* @__PURE__ */ new Set([
  "server-only",
  "convex/server",
  "@repo/database",
  "@repo/config/server",
  "@orpc/server",
  "@orpc/openapi",
  "drizzle-orm",
  "drizzle-kit",
  "pg",
  "stripe",
  "@chargily/chargily-pay",
  "@paddle/paddle-node-sdk",
  "@polar-sh/sdk",
]);

export async function readBoundedSource(
  file: string,
  relFile: string,
  maxFileBytes: number,
  remainingBytes: number,
  findings: ArchitectureFinding[],
): Promise<{ source?: string; bytes: number }> {
  // Refuse oversized files from their metadata before reading them: the byte
  // budget must bound I/O, not merely reject content already in memory.
  let metadata;
  try {
    metadata = await stat(file);
  } catch (error) {
    findings.push(readFailure(relFile, error));
    return { bytes: 0 };
  }
  const sizeLimit = sizeFinding(relFile, metadata.size, maxFileBytes, remainingBytes);
  if (sizeLimit) {
    findings.push(sizeLimit);
    return { bytes: metadata.size };
  }

  let source: string;
  try {
    source = await readFile(file, "utf8");
  } catch (error) {
    findings.push(readFailure(relFile, error));
    return { bytes: 0 };
  }
  // Recheck actual bytes: the file may have grown between stat and read.
  const bytes = Buffer.byteLength(source, "utf8");
  const actualLimit = sizeFinding(relFile, bytes, maxFileBytes, remainingBytes);
  if (actualLimit) {
    findings.push(actualLimit);
    return { bytes };
  }
  return { source, bytes };
}

function readFailure(relFile: string, error: unknown): ArchitectureFinding {
  return {
    id: "source-read-failure",
    severity: "BLOCKER",
    message: `Unable to read source file: ${errorCode(error)}`,
    file: relFile,
    rule: "source-coverage",
  };
}

function sizeFinding(
  relFile: string,
  bytes: number,
  maxFileBytes: number,
  remainingBytes: number,
): ArchitectureFinding | undefined {
  if (bytes > maxFileBytes) {
    return {
      id: "source-file-size-limit",
      severity: "BLOCKER",
      message: `Source file exceeds the ${maxFileBytes}-byte analysis limit`,
      file: relFile,
      rule: "source-coverage",
    };
  }
  if (bytes > remainingBytes) {
    return {
      id: "source-total-size-limit",
      severity: "BLOCKER",
      message: "Total source byte budget exhausted before analysis completed",
      file: relFile,
      rule: "source-coverage",
    };
  }
  return undefined;
}

export function parserFindings(
  findings: ArchitectureFinding[],
  file: string,
  source: string,
  parsed: ParsedFile,
): void {
  for (const diagnostic of parsed.diagnostics) {
    const start = diagnostic.labels[0]?.start ?? 0;
    const position = sourcePosition(source, start);
    findings.push({
      id: "parse-error",
      severity: "BLOCKER",
      message: `Unable to parse source: ${diagnostic.message.replace(/\s+/g, " ").trim()}`,
      file,
      rule: "parseable-source",
      ...position,
    });
  }
}

export function unresolvedImportFinding(
  file: string,
  resolution: ResolvedImport,
): ArchitectureFinding {
  return {
    id: "unresolved-owned-import",
    severity: "BLOCKER",
    message: `Unable to resolve project-owned ${resolution.reference.kind} '${resolution.specifier}' (${resolution.reason})`,
    file,
    rule: "import-resolution",
    line: resolution.reference.location.line,
    column: resolution.reference.location.column,
    specifier: resolution.specifier,
    importKind: resolution.reference.kind,
  };
}

export function decorateEdgeFindings(
  findings: ArchitectureFinding[],
  from: number,
  reference: ImportReference,
): void {
  for (let index = from; index < findings.length; index += 1) {
    const finding = findings[index];
    if (!finding) continue;
    finding.line ??= reference.location.line;
    finding.column ??= reference.location.column;
    finding.specifier ??= reference.specifier;
    finding.importKind ??= reference.kind;
  }
}

export function isServerOnlyImport(resolution: ResolvedImport): boolean {
  if (resolution.kind === "builtin") return true;
  const specifier = resolution.specifier.replace(/\\/g, "/");
  const base = specifier.startsWith("@")
    ? specifier.split("/").slice(0, 2).join("/")
    : specifier.split("/")[0];
  if (base === "better-auth") {
    // The client entries are browser-safe, and plugin access modules are shared
    // by client and server. Only the root, minimal initializer and adapters are
    // server-only.
    if (specifier === "better-auth/react" || specifier.startsWith("better-auth/client/"))
      return false;
    if (
      specifier === "better-auth" ||
      specifier === "better-auth/minimal" ||
      specifier.startsWith("better-auth/adapters/")
    )
      return true;
  }
  if (SERVER_ONLY_PACKAGES.has(specifier) || SERVER_ONLY_PACKAGES.has(base)) return true;
  // Resolved paths are compared like the resolver reaches them: case-insensitively.
  const target = resolution.target ? classificationPath(resolution.target) : "";
  if (target === "convex/_generated/api.js") return false;
  return (
    // `server` may be a directory or a basename such as packages/auth/src/server.ts.
    // `convex` stays directory/package-only: client adapters are named convex.ts.
    /(?:^|\/)(?:server(?:\/|\.|$)|convex(?:\/|$))/.test(target) ||
    /(?:^|\/)packages\/config\/src\/server(?:-schema)?\.[cm]?[jt]s$/.test(target) ||
    /(?:^|\/)src\/lib\/env\/server(?:-schema)?\.[cm]?[jt]s$/.test(target) ||
    /(?:^|\/)packages\/database(?:\/|$)/.test(target) ||
    /\/billing\/(?:src\/)?providers\//.test(target) ||
    /(?:^|\/)apps\/harness\//.test(target) ||
    /(?:^|\/)src\/(?:main|preload)\.[cm]?[jt]s$/.test(target)
  );
}

export function isAnalysisIncomplete(finding: ArchitectureFinding): boolean {
  return (
    finding.id === "project-root-unavailable" ||
    finding.id === "parse-error" ||
    finding.id === "unresolved-owned-import" ||
    finding.rule === "source-coverage" ||
    finding.rule === "source-collection" ||
    finding.rule === "package-discovery"
  );
}

function sourcePosition(source: string, offset: number): { line: number; column: number } {
  const prefix = source.slice(0, Math.max(0, offset));
  const lines = prefix.split(/\r?\n/);
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code?: unknown }).code ?? "UNKNOWN");
  }
  return error instanceof Error ? error.name : "UNKNOWN";
}
