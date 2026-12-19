// @allow-long 407: Harness security integration patches many independently owned generated files while preserving each capability boundary
import type { DatabaseProvider, FrameworkName, ProjectMode } from "../../../lib/addons.js";
import type { TemplateFile } from "../../shared.js";
import { securedHarnessChannelFile } from "./channel.js";
import {
  convexHarnessAdmissionAdapterFile,
  convexHarnessActorFile,
  convexHarnessFunctionsFile,
  convexHarnessOwnershipAdapterFile,
} from "./convex.js";
import { harnessFacadeFile, harnessFacadeIndexFile, harnessFacadeRouteFiles } from "./facade.js";
import { harnessAdmissionLifecycleHookFile } from "./hook.js";
import {
  harnessAdmissionReconcilerFile,
  harnessLifecycleCallbackFile,
  harnessLifecycleCallbackRouteFile,
} from "./lifecycle.js";
import { tanstackHarnessAgentPageFile } from "./page.js";
import { agentComponentFiles } from "../../apps/fragments/agent/components.js";
import { harnessFacadePolicyFile } from "./policy.js";
import {
  postgresHarnessActorFile,
  postgresHarnessAdmissionAdapterFile,
  postgresHarnessOwnershipAdapterFile,
} from "./postgres.js";
import { convexHarnessOwnershipSchemaFile, postgresHarnessOwnershipSchemaFile } from "./schema.js";
import {
  harnessAdmissionServiceFile,
  harnessOwnershipServiceFile,
  harnessOwnershipServiceIndexFile,
} from "./service.js";
import { harnessAdmissionStreamFile } from "./stream.js";

export interface HarnessSecurityIntegrationOptions {
  readonly auth: boolean;
  readonly database: DatabaseProvider;
  readonly agent: boolean;
  readonly framework: FrameworkName;
  readonly mode: ProjectMode;
  readonly web: boolean;
}

function upsert(
  files: readonly TemplateFile[],
  additions: readonly TemplateFile[],
): TemplateFile[] {
  const replacements = new Map(additions.map((entry) => [entry.path, entry]));
  const seen = new Set<string>();
  const result = files.map((entry) => {
    const replacement = replacements.get(entry.path);
    if (!replacement) return entry;
    seen.add(entry.path);
    return replacement;
  });
  for (const addition of additions) if (!seen.has(addition.path)) result.push(addition);
  return result;
}

function patch(
  files: readonly TemplateFile[],
  path: string,
  transform: (content: string) => string,
): TemplateFile[] {
  let found = false;
  const result = files.map((entry) => {
    if (entry.path !== path) return entry;
    found = true;
    return { ...entry, content: transform(entry.content) };
  });
  if (!found) throw new Error(`Harness security integration requires ${path}`);
  return result;
}

function addLine(content: string, line: string): string {
  return content.includes(line) ? content : `${content.trimEnd()}\n${line}\n`;
}

function patchManifestExport(content: string, key: string, target: string): string {
  const manifest = JSON.parse(content) as Record<string, unknown>;
  const exports = (manifest.exports ?? {}) as Record<string, string>;
  exports[key] = target;
  manifest.exports = Object.fromEntries(
    Object.entries(exports).sort(([left], [right]) => left.localeCompare(right)),
  );
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function patchManifestDependency(content: string, name: string, version: string): string {
  const manifest = JSON.parse(content) as Record<string, unknown>;
  const dependencies = (manifest.dependencies ?? {}) as Record<string, string>;
  dependencies[name] = version;
  manifest.dependencies = Object.fromEntries(
    Object.entries(dependencies).sort(([left], [right]) => left.localeCompare(right)),
  );
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function patchTanStackHarnessEnvironment(content: string): string {
  return content
    .replace(
      "# Leave origin empty for the integrated withEve process; set it for a separate Agent service",
      "# TanStack Start derives the private Harness loopback origin from EVE_NEXT_PRODUCTION_PORT; set EVE_NEXT_PRODUCTION_ORIGIN only for a remote Harness service",
    )
    .replace(/^EVE_NEXT_PRODUCTION_ORIGIN=.*$/m, "EVE_NEXT_PRODUCTION_ORIGIN=");
}

function patchProtectedPaths(content: string): string {
  const marker = 'export const PROTECTED_PATHS = ["/dashboard"';
  if (!content.includes(marker))
    throw new Error("Harness security could not find protected path list");
  return content.replace(marker, 'export const PROTECTED_PATHS = ["/agent", "/dashboard"');
}

function patchSingleDatabaseIndex(content: string): string {
  let result = content;
  const importLine = "import * as harnessSchema from './schema/harness';";
  if (!result.includes(importLine)) {
    const anchor = "import * as authSchema from './schema/auth';";
    if (!result.includes(anchor))
      throw new Error("Harness security could not find auth schema import");
    result = result.replace(anchor, `${anchor}\n${importLine}`);
  }
  if (!result.includes("...harnessSchema")) {
    result = result.replace(/schema:\s*\{([^}]*)\}/s, (_match, body: string) => {
      const existing = body.trim().replace(/,\s*$/, "");
      return `schema: { ${existing}, ...harnessSchema }`;
    });
  }
  return result;
}

function patchConvexRootSchema(content: string): string {
  let result = content;
  const importLine = 'import { harnessTables } from "./schema/harness";';
  if (!result.includes(importLine)) result = `${importLine}\n${result}`;
  if (!result.includes("...harnessTables,")) {
    const marker = "export default defineSchema({";
    if (!result.includes(marker))
      throw new Error("Harness security could not find Convex schema root");
    result = result.replace(marker, `${marker}\n  ...harnessTables,`);
  }
  return result;
}

function patchHarnessSecurityDocs(content: string): string {
  const line =
    "- Browser Harness traffic uses the canonical `/api/agent/harness/v1/*` facade; the eve browser SDK's `/api/agent/eve/v1/*` is the same entrypoint. Raw `/eve/v1/*` routes accept only the generated server-side proxy credential, and every durable session operation is owner/tenant checked.";
  const gatewayLine =
    "- Harness model calls require `AI_GATEWAY_API_KEY` (or Vercel OIDC credentials). The key is validated at the first agent session, so the web application boots without it; `HARNESS_INTERNAL_AUTH_SECRET` must be a real 32+ character secret, never the generated placeholder.";
  const updated = content
    .replace(
      "Harness is emitted as `apps/harness`; do not assume a web-framework mounting adapter that was not generated.",
      "Harness is emitted as `apps/harness`; TanStack Start mounts the authenticated application facade at `/api/agent`, while the standalone Harness process remains private.",
    )
    .replace(
      "The project root is the Harness application root and `agent/` is its authored surface. No web-framework mounting adapter is generated for this target; `bun run harness:dev` and `bun run harness:start` operate the standalone backend.",
      "The project root is the Harness application root and `agent/` is its authored surface. TanStack Start mounts the authenticated application facade at `/api/agent`; `bun run harness:dev` and `bun run harness:start` operate the private standalone backend.",
    )
    .replace(
      "This TanStack Start output does not generate a framework mounting adapter; run Harness as a standalone backend and configure clients with its host when needed.",
      "TanStack Start mounts an authenticated application facade at `/api/agent`; run Harness as a private standalone backend and set `EVE_NEXT_PRODUCTION_ORIGIN` to that service origin.",
    );
  let result = updated.includes(line) ? updated : `${updated.trimEnd()}\n${line}\n`;
  if (!result.includes(gatewayLine)) result = `${result.trimEnd()}\n${gatewayLine}\n`;
  return result;
}

interface HarnessApplicationPaths {
  readonly dbMigrateTool: string;
  readonly instructions: string;
  readonly moduleDesignSkill: string;
  readonly workflowSkill: string;
}

function harnessApplicationPaths(mode: ProjectMode): HarnessApplicationPaths {
  const prefix = mode === "monorepo" ? "apps/harness/" : "";
  return {
    dbMigrateTool: `${prefix}agent/tools/db_migrate.ts`,
    instructions: `${prefix}agent/instructions.md`,
    moduleDesignSkill: `${prefix}agent/skills/module-design.md`,
    workflowSkill: `${prefix}agent/skills/ghostinit-workflow.md`,
  };
}

function databaseDescription(database: DatabaseProvider): string {
  if (database === "convex") return "Convex";
  if (database === "none") return "no database adapter";
  return "the Drizzle Postgres adapter";
}

function harnessStack(options: HarnessSecurityIntegrationOptions): string {
  return [
    options.mode === "monorepo" ? "Turborepo + Bun" : "Bun",
    options.framework === "tanstack-start" ? "TanStack Start (Vite)" : "Next.js App Router",
    options.database === "convex"
      ? "Convex"
      : options.database === "none"
        ? "no database"
        : "Drizzle PG",
    ...(options.auth ? ["Better Auth"] : []),
    "oRPC",
    "Tailwind Base UI",
    "harness",
  ].join(" + ");
}

function patchHarnessInstructions(
  content: string,
  options: HarnessSecurityIntegrationOptions,
): string {
  let result = content
    .replace(
      /^- Turborepo \+ Bun \+ Next\.js App Router \+ Drizzle PG \+ Better Auth \+ oRPC \+ Tailwind Base UI \+ harness\.$/m,
      `- ${harnessStack(options)}.`,
    )
    .replace(/the selected database adapter/g, databaseDescription(options.database));
  if (options.database === "postgres") return result;
  const capability =
    options.database === "convex"
      ? "Sync registries, check architecture, and deploy Convex schema and functions"
      : "Sync registries and check architecture (no database is selected)";
  result = result
    .replace(/^- Sync registries, check architecture, db migrate$/m, `- ${capability}`)
    .replace(
      /^- Sync registries, check architecture, and manage database migrations\.$/m,
      `- ${capability}.`,
    )
    .replace(/, and `db_migrate` tools/g, " tools")
    .replace(/, db_migrate when appropriate/g, " when appropriate");
  return result;
}

function patchHarnessWorkflowSkill(
  content: string,
  options: HarnessSecurityIntegrationOptions,
): string {
  if (options.database === "postgres") return content;
  const step =
    options.database === "convex"
      ? "2. Env: review the generated .env.local vendor placeholders without copying over its self-issued secrets, then run bun run install:bootstrap and bunx convex dev"
      : "2. Env: review the generated .env.local vendor placeholders without copying over its self-issued secrets, then run bun run install:bootstrap";
  return content.replace(/^2\. Env:.*$/m, step);
}

function patchHarnessModuleDesignSkill(
  content: string,
  options: HarnessSecurityIntegrationOptions,
): string {
  if (options.database === "postgres") return content;
  if (options.database === "convex") {
    return content
      .replace("Plus DB schema and tests.", "Plus a Convex schema entry and tests.")
      .replace(
        "## DB Schema\npgTable pluralized, userId FK cascade.",
        '## DB Schema\ndefineTable in convex/schema with ownerId: v.id("users").',
      );
  }
  return content
    .replace("Plus DB schema and tests.", "Plus tests (no database is selected).")
    .replace(
      "## DB Schema\npgTable pluralized, userId FK cascade.",
      "## DB Schema\nNo database is selected; keep domain and application layers persistence-agnostic.",
    );
}

function selectHarnessApplicationContent(
  files: readonly TemplateFile[],
  options: HarnessSecurityIntegrationOptions,
): TemplateFile[] {
  const paths = harnessApplicationPaths(options.mode);
  return files
    .filter((entry) => options.database === "postgres" || entry.path !== paths.dbMigrateTool)
    .map((entry) => {
      if (entry.path === paths.instructions) {
        return { ...entry, content: patchHarnessInstructions(entry.content, options) };
      }
      if (entry.path === paths.workflowSkill) {
        return { ...entry, content: patchHarnessWorkflowSkill(entry.content, options) };
      }
      if (entry.path === paths.moduleDesignSkill) {
        return { ...entry, content: patchHarnessModuleDesignSkill(entry.content, options) };
      }
      return entry;
    });
}

function hasManualPaymentBilling(files: readonly TemplateFile[]): boolean {
  return files.some(
    (entry) =>
      entry.path === "convex/manualPayments.ts" ||
      entry.path.endsWith("/schema/manual-payments.ts"),
  );
}

function hasApplicationBilling(files: readonly TemplateFile[]): boolean {
  return files.some(
    (entry) =>
      entry.path === "convex/billing.ts" ||
      entry.path === "packages/database/src/schema/billing.ts" ||
      entry.path.endsWith("/db/schema/billing.ts"),
  );
}

export function integrateHarnessSecurityFiles(
  baseFiles: readonly TemplateFile[],
  options: HarnessSecurityIntegrationOptions,
): TemplateFile[] {
  if (!options.agent) return [...baseFiles];
  const enabled =
    options.auth &&
    options.web &&
    (options.database === "postgres" || options.database === "convex");
  let files = upsert(baseFiles, [securedHarnessChannelFile(options.mode, enabled)]);
  files = selectHarnessApplicationContent(files, options);
  const nextPagePath =
    options.mode === "monorepo" ? "apps/web/src/app/agent/page.tsx" : "src/app/agent/page.tsx";
  const tanstackPagePath =
    options.mode === "monorepo" ? "apps/web/src/routes/agent.tsx" : "src/routes/agent.tsx";
  if (!enabled) {
    return files.filter((entry) => entry.path !== nextPagePath && entry.path !== tanstackPagePath);
  }
  const hasBilling = hasApplicationBilling(baseFiles);
  const hasManualBilling = hasManualPaymentBilling(baseFiles);

  const persistentFiles =
    options.database === "postgres"
      ? [
          postgresHarnessOwnershipSchemaFile(options.mode),
          postgresHarnessActorFile(options.mode),
          postgresHarnessOwnershipAdapterFile(options.mode),
          postgresHarnessAdmissionAdapterFile(options.mode, hasBilling, hasManualBilling),
        ]
      : [
          convexHarnessOwnershipSchemaFile(),
          convexHarnessFunctionsFile(hasBilling, hasManualBilling),
          convexHarnessActorFile(options.mode),
          convexHarnessOwnershipAdapterFile(options.mode),
          convexHarnessAdmissionAdapterFile(options.mode),
        ];
  files = upsert(files, [
    harnessOwnershipServiceFile(options.mode),
    harnessAdmissionServiceFile(options.mode),
    harnessOwnershipServiceIndexFile(options.mode),
    harnessFacadePolicyFile(options.mode),
    harnessAdmissionStreamFile(options.mode),
    harnessAdmissionReconcilerFile(options.mode),
    harnessLifecycleCallbackFile(options.mode),
    harnessFacadeFile(options.mode, options.framework),
    harnessFacadeIndexFile(options.mode),
    ...harnessFacadeRouteFiles(options.mode, options.framework),
    harnessLifecycleCallbackRouteFile(options.mode, options.framework),
    harnessAdmissionLifecycleHookFile(options.mode),
    ...agentComponentFiles(options.mode),
    ...(options.framework === "tanstack-start" ? [tanstackHarnessAgentPageFile(options.mode)] : []),
    ...persistentFiles,
  ]);

  if (options.framework === "nextjs") {
    // The Next agent page is a thin re-export of the feature screen; there is
    // no page-local content worth rewriting. Only the protected path list lives here.
    const proxyPath = options.mode === "monorepo" ? "apps/web/src/proxy.ts" : "src/proxy.ts";
    files = patch(files, proxyPath, patchProtectedPaths);
  } else {
    for (const path of [".env.example", ".env.local"]) {
      files = patch(files, path, patchTanStackHarnessEnvironment);
    }
  }

  if (options.database === "postgres") {
    if (options.mode === "monorepo") {
      files = patch(files, "packages/database/src/schema/index.ts", (content) =>
        addLine(
          content,
          'export { harnessAgentAdmissions, harnessAgentRuntimeEvents, harnessAgentRuntimeSessions, harnessAgentSessions } from "./harness";',
        ),
      );
    } else {
      files = patch(files, "src/server/db/index.ts", patchSingleDatabaseIndex);
    }
  } else {
    files = patch(files, "convex/schema.ts", patchConvexRootSchema);
  }

  if (options.mode === "monorepo") {
    files = patch(files, "packages/api/package.json", (content) => {
      const withExport = patchManifestExport(content, "./harness", "./src/harness/index.ts");
      return options.database === "postgres" && hasBilling
        ? patchManifestDependency(withExport, "@repo/billing", "workspace:*")
        : withExport;
    });
    files = patch(files, "packages/services/package.json", (content) =>
      patchManifestExport(content, "./harness", "./src/harness/index.ts"),
    );
  }
  for (const path of [
    "AGENTS.md",
    "CLAUDE.md",
    "README.md",
    ".cursor/rules/ghostinit.mdc",
    ".windsurf/rules/ghostinit.md",
  ]) {
    if (files.some((entry) => entry.path === path)) {
      files = patch(files, path, patchHarnessSecurityDocs);
    }
  }
  return files;
}
