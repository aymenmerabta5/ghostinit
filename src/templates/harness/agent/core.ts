import { file, type TemplateFile } from "../../shared.js";
import * as v from "../../versions.js";

export function harnessAgentFile(): TemplateFile {
  return file(
    "apps/harness/agent/agent.ts",
    `import { defineAgent } from "eve";
export default defineAgent({
  model: "anthropic/claude-sonnet-5",
  // Pin the AI Gateway catalog's context window so agent compilation never
  // depends on a network fetch to /v1/models/catalog.
  modelContextWindowTokens: 1_000_000,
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
