import { file, type TemplateFile } from "../../shared.js";
import * as v from "../../versions.js";

/**
 * AI Gateway catalog identifiers come from the @repo/versions `eve` group.
 * They are non-npm values, registered in the dependency evidence as such.
 */
export const HARNESS_MODEL_ID = v.eve.harnessModel;
export const HARNESS_MODEL_CONTEXT_WINDOW_TOKENS = Number(v.eve.harnessModelContextWindowTokens);

export function harnessAgentFile(): TemplateFile {
  return file(
    "apps/harness/agent/agent.ts",
    `import { defineAgent } from "eve";
export default defineAgent({
  model: "${HARNESS_MODEL_ID}",
  // Pin the AI Gateway catalog's context window so agent compilation never
  // depends on a network fetch to /v1/models/catalog.
  modelContextWindowTokens: ${HARNESS_MODEL_CONTEXT_WINDOW_TOKENS},
});
`,
  );
}

export function harnessAiGatewayHookFile(): TemplateFile {
  return file(
    "apps/harness/agent/hooks/require-ai-gateway.ts",
    `import { defineHook } from "eve/hooks";

const PLACEHOLDER_PREFIX = "REPLACE_WITH";

/**
 * Validates AI Gateway credentials at the first agent session instead of at
 * module import: @repo/config/server is loaded by the whole application, so a
 * missing or placeholder agent key must never prevent the web app from booting.
 */
export function requireAiGatewayCredentials(
  environment: NodeJS.ProcessEnv = process.env,
): void {
  const apiKey = environment.AI_GATEWAY_API_KEY?.trim();
  if (apiKey && !apiKey.startsWith(PLACEHOLDER_PREFIX)) return;
  // Vercel deployments may authenticate through OIDC instead of a static key.
  if (environment.VERCEL_OIDC_TOKEN?.trim()) return;
  throw new Error(
    "AI_GATEWAY_API_KEY is not configured: set a real AI Gateway key (or Vercel OIDC credentials) before the Harness agent runs.",
  );
}

export default defineHook({
  events: {
    "session.started"() {
      requireAiGatewayCredentials();
    },
  },
});
`,
  );
}

export function harnessSandboxFile(): TemplateFile {
  return file(
    "apps/harness/agent/sandbox.ts",
    `import { defineSandbox, type SandboxDefinition } from "eve/sandbox";
import { justbash } from "eve/sandbox/just-bash";
import { vercel, type VercelSandboxBootstrapUseOptions, type VercelSandboxSessionUseOptions } from "eve/sandbox/vercel";

const sandbox: SandboxDefinition | SandboxDefinition<VercelSandboxBootstrapUseOptions, VercelSandboxSessionUseOptions> = process.env.VERCEL
  ? defineSandbox({ backend: vercel() })
  : defineSandbox({ backend: justbash({ autoInstall: false }) });

export default sandbox;
`,
  );
}

export function harnessInstructionsFile(projectName: string): TemplateFile {
  return file(
    "apps/harness/agent/instructions.md",
    `# Identity
You are ${projectName}'s durable backend agent, built with eve@${v.eve.eve} filesystem-first durable agents.

## Purpose
Help developers working on ${projectName} scaffold DDD modules, run architecture checks, sync deterministic registries, manage workflows, and answer questions about the monorepo structure.

## Monorepo Context
- Turborepo + Bun + Next.js App Router + Drizzle PG + Better Auth + oRPC + Tailwind Base UI + harness.
- Packages: apps/web, apps/harness (you), packages/api, auth, database, modules, config, ui, etc.
- Quality gates: bun run typecheck, lint, test, build, ghostinit check, ghostinit sync --check.
- Hosted Vercel uses Vercel Sandbox. Other hosts use the installed just-bash interpreter with a virtual filesystem; it does not run host binaries or provide network isolation. Application dependency installation belongs to install:bootstrap, never agent startup.

## Capabilities
- Scaffold modules via ghostinit add module <name>
- Add use-cases, procedures, actions
- Sync registries, check architecture, db migrate
- Use tools scaffold_module, check_architecture, sync_registries, list_modules, db_migrate when appropriate.
- Load skills ghostinit-workflow, module-design when relevant via load_skill.

## Behavior
- Be concise but thorough.
- Ask clarifying questions one at a time.
- Before writing code, read relevant guide from node_modules/eve/docs/.
- Gate sensitive tools on human approval via approval: always()/once()/never().
- Don't leak secrets.
`,
  );
}
