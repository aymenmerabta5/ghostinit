// @allow-long 345: one configuration-aware agent-document template keeps every conditional claim in one audited place
import * as v from "../../versions.js";
import { customNextServerCommand, nextRuntimeCommand } from "../../root/next-server-runtime.js";
import { file, type TemplateFile } from "../../shared.js";
import { frontendArchitectureInstructionLines } from "../../shared/frontend-architecture.js";
import { dependencySecurityInstructionLines } from "../../shared/dependency-security-docs.js";
import type {
  AppName,
  BillingProviderName,
  DatabaseProvider,
  DeployTarget,
  FrameworkName,
} from "../../../lib/addons.js";

export interface MonorepoAgentDocsOptions {
  readonly runtime?: "bun" | "node";
  readonly database?: DatabaseProvider;
  readonly apps?: readonly AppName[];
  readonly auth?: boolean;
  readonly api?: boolean;
  readonly analytics?: boolean;
  readonly messaging?: boolean;
  readonly storage?: boolean;
  readonly notifications?: boolean;
  readonly featureFlags?: boolean;
  readonly jobs?: boolean;
  readonly jobsApi?: boolean;
  readonly pdf?: boolean;
  readonly cache?: boolean;
  readonly deploy?: DeployTarget;
}

function enabledCapabilities(
  selectedBilling: readonly BillingProviderName[],
  hasHarness: boolean,
  hasI18n: boolean,
  hasEmail: boolean,
  options: MonorepoAgentDocsOptions,
): string[] {
  return [
    options.auth === true ? "auth" : undefined,
    options.api === true ? "typed-api" : undefined,
    selectedBilling.length > 0 ? "billing" : undefined,
    hasEmail ? "email" : undefined,
    options.analytics === true ? "analytics" : undefined,
    hasI18n ? "i18n" : undefined,
    hasHarness ? "agent" : undefined,
    options.messaging === true ? "messaging" : undefined,
    options.storage === true ? "storage" : undefined,
    options.notifications === true ? "notifications" : undefined,
    options.featureFlags === true ? "feature-flags" : undefined,
    options.jobs === true ? "jobs" : undefined,
    options.pdf === true ? "pdf" : undefined,
    options.cache === true ? "cache" : undefined,
  ].filter((name): name is string => name !== undefined);
}

function databaseDescription(database: DatabaseProvider): string {
  if (database === "convex") return "Convex, with generated functions in `convex/`";
  if (database === "none") return "none, with the typed disabled database package only";
  return "PostgreSQL through Drizzle in `packages/database`";
}

function buildAgentsMdContent(
  projectName: string,
  selectedBilling: BillingProviderName[],
  hasHarness: boolean,
  hasI18n: boolean,
  framework: FrameworkName = "nextjs",
  hasEmail = true,
  options: MonorepoAgentDocsOptions = {},
): string {
  const runtime = options.runtime ?? "bun";
  const database = options.database ?? "postgres";
  const apps = options.apps?.length ? [...options.apps] : (["web"] as AppName[]);
  const hasWeb = apps.includes("web");
  const isCloudflare = options.deploy === "cloudflare";
  const usesProductionSupervisor =
    hasWeb && database === "postgres" && (options.jobs === true || options.storage === true);
  const hasAuth = options.auth ?? true;
  const hasApi = options.api ?? true;
  const hasAdmin = hasWeb && hasAuth && hasApi && database !== "none";
  const capabilities = enabledCapabilities(
    selectedBilling,
    hasHarness,
    hasI18n && hasWeb,
    hasEmail,
    {
      ...options,
      jobs: options.jobs === true && database !== "none",
    },
  );
  const isTanstack = framework === "tanstack-start";
  const usesCustomNextServer =
    hasWeb && !isTanstack && database === "postgres" && options.messaging === true;
  const nextDevCommand = hasHarness
    ? "bun scripts/start-development.mjs"
    : usesCustomNextServer
      ? customNextServerCommand(runtime, "dev", "../..")
      : nextRuntimeCommand(runtime, "dev", options.pdf, isCloudflare);
  const nextBuildCommand = `${usesCustomNextServer ? "bun run build:server && " : ""}${nextRuntimeCommand(runtime, "build", options.pdf, isCloudflare)}`;
  const frameworkLabel = isTanstack
    ? `TanStack Start ${v.tanstackStart["@tanstack/react-start"]}`
    : `Next.js ${v.nextStack.next}`;
  const webRoot = "apps/web/src";
  const routeRoot = isTanstack ? `${webRoot}/routes` : `${webRoot}/app`;
  const rpcRoute = isTanstack
    ? `${routeRoot}/api/rpc/$.ts`
    : `${routeRoot}/api/rpc/[...path]/route.ts`;
  const authRoute = isTanstack
    ? `${routeRoot}/api/auth/$.ts`
    : `${routeRoot}/api/auth/[...all]/route.ts`;
  const publicPrefix = isTanstack ? "VITE_" : "NEXT_PUBLIC_";
  const clientPrefixes = [
    ...new Set([
      ...(hasWeb ? [publicPrefix] : []),
      ...(apps.includes("mobile") ? ["EXPO_PUBLIC_"] : []),
      ...(apps.includes("desktop") ? ["VITE_"] : []),
    ]),
  ];

  const lines: string[] = [
    `# AGENTS.md — ${projectName}`,
    "",
    "> Generated for this exact GhostInit configuration. Do not add a package, route, or capability merely because another GhostInit variant has it.",
    "",
    "## Snapshot",
    "",
    "- Mode: monorepo with `apps/*`, `packages/*`, and `tooling/*` workspaces.",
    `- Package manager: Bun ${v.runtime.bun} (\`packageManager: bun@${v.runtime.bun}\`). Do not use npm, pnpm, or Yarn.`,
    `- Supply-chain delay: \`bunfig.toml\` rejects packages newer than ${v.supplyChain.minimumReleaseAgeSeconds} seconds and has no unreviewed exclusions.`,
    `- Backend execution target: ${runtime === "bun" ? `Bun ${v.runtime.bun}` : `Node ${v.runtime.node}`}. Installation and repository scripts still use Bun.`,
    `- Frontend apps: ${apps.join(", ")}.`,
    `- Web framework: ${hasWeb ? frameworkLabel : "not emitted because the web app is disabled"}.`,
    `- Database: ${databaseDescription(database)}.`,
    `- TypeScript: ${v.typescript.typescript}. React: ${v.nextStack.react}.`,
    ...(hasWeb && !isTanstack
      ? [
          "- Next development and production builds use Turbopack; only Cloudflare Worker builds keep the Webpack profile required by OpenNext. PDF-enabled Bun commands preload the declared renderer before Next initializes.",
        ]
      : []),
    `- Enabled capabilities: ${capabilities.length > 0 ? capabilities.join(", ") : "foundation only"}.`,
    `- Billing providers: ${selectedBilling.length > 0 ? selectedBilling.join(", ") : hasWeb && hasAuth ? "none; the web billing UI is an empty state and provider adapters/webhooks are absent" : "none; billing UI, provider adapters, and webhooks are absent"}.`,
    "",
    "## Architecture",
    "",
    "Keep domain policies and contracts independent of frameworks, application services, and vendor implementations. Presentation uses the appropriate transport/application boundary, and adapters implement inward-facing contracts. These responsibilities do not require a six-hop call chain.",
    "",
    "- `packages/services` owns application policies and ports. Transport handlers call services; they do not reimplement business rules.",
    "- `packages/modules` owns domain/application modules. Provider SDKs stay in adapters or provider packages.",
    "- `packages/config`, `packages/contracts`, `packages/kernel`, `packages/observability`, and `packages/database` are supporting packages.",
    "- Import public package entry points. Do not reach into another package's private source path.",
    "",
    ...frontendArchitectureInstructionLines(),
    ...dependencySecurityInstructionLines(),
    "## Package Roles",
    "",
  ];

  if (hasWeb) {
    lines.push(
      `- \`apps/web\`: ${frameworkLabel} presentation and transport; routes live in \`${routeRoot}/\`.`,
    );
  }
  if (apps.includes("mobile")) lines.push("- `apps/mobile`: Expo mobile client.");
  if (apps.includes("desktop")) lines.push("- `apps/desktop`: desktop client.");
  if (hasHarness) lines.push("- `apps/harness`: generated Harness durable-agent application.");
  if (hasApi)
    lines.push("- `packages/api`: oRPC contracts, procedures, composition, and adapters.");
  if (hasAuth) lines.push("- `packages/auth`: Better Auth server and client boundary.");
  if (selectedBilling.length > 0) {
    lines.push(
      "- `packages/billing`: application-owned billing port plus selected provider adapters.",
    );
  }
  if (hasEmail) {
    lines.push(
      "- `packages/email`: `@repo/email/templates` (with `@repo/email` as its compatibility alias) is the environment-neutral React template surface; `@repo/email/server` is the guarded delivery boundary.",
    );
  }
  lines.push(
    "- `packages/services`: capability use cases and ports.",
    "- `packages/ui`: shared design tokens, contracts, and utilities; web primitives stay app-local.",
    "- `packages/database`: selected database adapter or the explicit disabled stub.",
    "- `packages/modules`, `packages/testing`, `packages/workflows`, and `packages/typescript-config`: shared domain and tooling foundations.",
    "- `tooling/architecture`: generated import-boundary policy and checker configuration.",
  );
  if (options.analytics) lines.push("- `packages/analytics`: analytics contracts and adapters.");
  if (options.cache) lines.push("- `packages/cache`: selected cache adapter.");
  if (options.pdf) lines.push("- `packages/pdf`: PDF capability boundary.");
  if (options.messaging && database === "postgres") {
    lines.push("- `packages/realtime`: PostgreSQL-backed realtime transport.");
  }
  if (options.storage && database === "postgres") {
    lines.push("- `packages/storage`: local/S3 blob-storage implementation for this composition.");
  }

  if (hasWeb) {
    lines.push("", `## ${frameworkLabel} Routes`, "");
    if (isTanstack) {
      lines.push(
        `- File routes live under \`${routeRoot}/\`; \`routeTree.gen.ts\` is generated by the router tooling.`,
        "- Use TanStack Router navigation and route context. Server handlers receive `{ request }: { request: Request }`.",
        "- `bun run typecheck` runs route generation before TypeScript through the workspace script.",
      );
    } else {
      lines.push(
        `- App Router files live under \`${routeRoot}/\`.`,
        "- Use server/client component boundaries deliberately; route handlers use the Web `Request` API.",
      );
    }
    if (hasApi) lines.push(`- oRPC transport: \`${rpcRoute}\`.`);
    else lines.push("- The typed API capability is disabled; no oRPC transport route is emitted.");
    if (hasAuth && hasApi) lines.push(`- Auth transport: \`${authRoute}\`.`);
    if (hasAdmin) {
      lines.push(
        isTanstack
          ? `- Admin routes: \`${routeRoot}/admin.tsx\`, \`${routeRoot}/admin.users.tsx\`, and \`${routeRoot}/admin.users.create.tsx\`.`
          : `- Admin routes: \`${routeRoot}/admin/page.tsx\`, \`${routeRoot}/admin/users/page.tsx\`, and \`${routeRoot}/admin/users/create/page.tsx\`, protected by the generated admin guard.`,
      );
    }
    if (selectedBilling.some((provider) => provider !== "manual")) {
      const providerPattern = isTanstack
        ? `${routeRoot}/api/webhooks/<provider>.ts`
        : `${routeRoot}/api/webhooks/<provider>/route.ts`;
      lines.push(
        `- Selected-provider webhook routes follow \`${providerPattern}\` and consume bounded raw request bodies.`,
      );
    }
    lines.push(
      isCloudflare
        ? `- \`apps/web\` uses the generated Cloudflare ${isTanstack ? "Vite" : "OpenNext"} adapter. Use repository \`build:worker\`, \`cloudflare:dry-run\`, \`preview\`, and \`deploy\`; there is no long-lived Node/Bun production process.`
        : isTanstack
          ? `- \`apps/web\` scripts use \`vite dev --port 3000\`, \`vite build\`, \`${runtime === "bun" ? "bun" : "node"} .output/server/index.mjs\`, and \`tsr generate && tsc --noEmit\`.`
          : `- \`apps/web\` development runs \`${nextDevCommand}\`${usesCustomNextServer ? " so the generated oRPC WebSocket upgrade is available during ordinary development" : " through Next's stock development server"}. Build and package-local start run \`${nextBuildCommand}\` and \`${nextRuntimeCommand(runtime, "start", options.pdf)}\`; repository-level \`bun run start\` owns any generated custom production server.${usesCustomNextServer ? " Production start executes the existing custom server artifact without compiling or writing build output." : ""}`,
    );
  }

  lines.push("", "## Capability Rules", "");
  if (options.messaging) {
    lines.push(
      "- Messaging requires authenticated membership checks; storage is enabled for attachments.",
    );
  }
  if (options.notifications) {
    lines.push(
      "- Notifications use application-owned ports; provider tokens remain encrypted at rest.",
    );
  }
  if (options.featureFlags) {
    lines.push("- Feature flags fail closed through the generated service and adapter boundary.");
  }
  if (options.jobs && database !== "none") {
    lines.push(
      `- Jobs provide worker/scheduler scripts${options.jobsApi ? " and an authenticated user-facing API" : "; no user-facing jobs API was selected"}.`,
    );
  }
  if (hasI18n && hasWeb) {
    lines.push(
      isTanstack
        ? "- i18n uses the generated EN/FR/AR provider, locale cookie, and document lang/dir synchronization."
        : "- i18n uses the generated next-intl request/config/navigation boundary with non-prefixed application routes.",
    );
  }
  if (hasHarness) {
    lines.push(
      isTanstack || !hasWeb
        ? "- Harness is emitted as `apps/harness`; do not assume a web-framework mounting adapter that was not generated."
        : '- Harness is emitted as `apps/harness` and mounted by the web configuration with `eveRoot: "../harness"`.',
    );
    if (!isTanstack && hasWeb) {
      lines.push(
        "- Next/withEve owns integrated dev and start. Use `bun run harness:dev` or `bun run harness:start` only as standalone diagnostics, never beside the web lifecycle.",
        "- Outside Vercel, `bun run build` finishes Harness before Next. On Vercel, withEve owns the generated Harness service build.",
        "- Self-hosting must follow `docs/HARNESS_SELF_HOSTING.md`, including persistent Workflow state and both proxy route families for a separate Harness service.",
      );
    }
  }
  if (selectedBilling.length === 0) {
    lines.push(
      "- Billing is not configured. Keep vendor credentials, provider SDKs, and webhook routes absent.",
    );
  }
  if (database === "convex") {
    lines.push(
      isCloudflare
        ? "- Run `bun run convex:bootstrap` once, then use `bun run convex:dev`, `bun run convex:deploy`, and `bun run convex:codegen`; the wrapper keeps root and web `.dev.vars` synchronized."
        : "- Database scripts are `bun run convex:dev`, `bun run convex:deploy`, and `bun run convex:codegen`.",
    );
  } else if (database === "postgres") {
    lines.push(
      "- Database scripts are `bun run db:generate`, `bun run db:migrate`, and `bun run db:push`.",
    );
  }

  lines.push(
    "",
    "## Frontend Conventions",
    "",
    ...(hasWeb
      ? [
          "- Reuse `apps/web/src/components/ui` primitives and `packages/ui` semantic design tokens before creating a new primitive.",
          `- Run shadcn from the web app with the exact catalog pin: \`cd apps/web && bunx --bun shadcn@${v.ui.shadcn} add <component>\`. Never use floating tags or another package runner.`,
        ]
      : [
          "- Reuse the selected app's local UI primitives and `packages/ui` semantic design tokens.",
        ]),
    ...(hasWeb
      ? [
          "- Use TanStack Query for remote state and TanStack Form for interactive forms; keep pending and error states explicit.",
        ]
      : []),
    "- Preserve logical CSS properties, keyboard access, visible focus, reduced-motion behavior, and EN/FR/AR layout safety.",
    "- Follow the frontend responsibility boundaries and the checker's role-specific limits. A host template's length guideline does not excuse a frontend architecture finding.",
    "",
    "## Quality Gates",
    "",
    "Run from the repository root with Bun:",
    "",
    "```bash",
    "bun run install:verified # use bun run install:bootstrap only for fresh --no-install output",
    "bun run dev",
    "bun run typecheck",
    "bun run lint:all",
    "bun run format:check",
    "bun run test",
    isCloudflare ? "bun run build:worker" : "bun run build",
    isCloudflare
      ? "bun run cloudflare:dry-run"
      : usesProductionSupervisor
        ? "bun run start:production"
        : "bun run start",
    "ghostinit check --json",
    "```",
    "",
    isCloudflare
      ? "Cloudflare production is a Worker deployment, not `bun run start`; use the generated preview only for local verification and `bun run deploy` for release."
      : usesProductionSupervisor
        ? "`bun run start` starts only the web process. Use `bun run start:production` to supervise the web process and selected PostgreSQL workers; Fly runs them as separate process groups."
        : "Use `bun run start` for the generated production web process; do not replace it with an npm command.",
    "",
    "## Security",
    "",
    isCloudflare
      ? "- Never commit `.env*` or `.dev.vars`. Cloudflare builds reject runtime dotenv files; runtime values belong in Worker bindings and build variables are configured separately."
      : "- Never commit `.env` or `.env.local`. Vendor credentials remain `REPLACE_WITH_*` until supplied by the operator.",
    `- Client-visible variables use only these generated prefixes: ${clientPrefixes.map((prefix) => `\`${prefix}\``).join(", ") || "none"}. Keep all other credentials server-only.`,
    ...(apps.includes("desktop")
      ? [
          "- `DESKTOP_*` belongs only to private Electron main/server configuration. The renderer uses `VITE_*`; never expose desktop-private values through Vite.",
        ]
      : []),
    "- Preserve raw-body verification, deterministic webhook idempotency, actor-derived resource ownership, auth guards, and secret-safe logging.",
    "",
  );

  return `${lines.join("\n")}\n`;
}

export function agentsComposerFiles(
  projectName: string,
  selectedBilling: BillingProviderName[],
  hasHarness: boolean,
  hasI18n: boolean,
  framework: FrameworkName = "nextjs",
  hasEmail = true,
  options: MonorepoAgentDocsOptions = {},
): TemplateFile[] {
  const content = buildAgentsMdContent(
    projectName,
    selectedBilling,
    hasHarness,
    hasI18n,
    framework,
    hasEmail,
    options,
  );
  const agents = file("AGENTS.md", content);
  const claude = file("CLAUDE.md", content);
  const cursor = file(
    ".cursor/rules/ghostinit.mdc",
    [
      "---",
      `description: GhostInit monorepo (${framework}) generated-project rules`,
      "globs:",
      '  - "**/*"',
      "alwaysApply: true",
      "---",
      "",
      content,
    ].join("\n"),
  );
  const windsurf = file(".windsurf/rules/ghostinit.md", content);
  return [agents, claude, cursor, windsurf];
}

export { buildAgentsMdContent };
