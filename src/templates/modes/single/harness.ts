import type { BillingProviderName, FrameworkName } from "../../../lib/addons.js";
import { harnessFiles as monorepoHarnessFiles } from "../../harness.js";
import type { TemplateFile } from "../../shared.js";

const HARNESS_APPLICATION_PREFIX = "apps/harness/";
const SINGLE_HARNESS_ROOT_PREFIXES = ["agent/", "evals/", "examples/", "lib/"] as const;
const SINGLE_HARNESS_ROOT_FILES = new Set(["nitro.config.mjs"]);

/** Single mode has no framework mount for native apps; Expo still owns the project root. */
export type SingleHarnessFramework = FrameworkName | "expo";

function singleHarnessInstructions(projectName: string, framework: SingleHarnessFramework): string {
  const frameworkDescription =
    framework === "tanstack-start"
      ? "TanStack Start with Vite"
      : framework === "expo"
        ? "Expo Router with React Native"
        : "Next.js App Router";
  const integrationDescription =
    framework === "tanstack-start"
      ? "TanStack Start mounts the same-origin authenticated application facade at /api/agent. The raw Harness durable backend remains private at EVE_NEXT_PRODUCTION_ORIGIN."
      : framework === "expo"
        ? "The Expo application does not mount Harness routes; the durable backend runs as a separate runtime and the mobile client talks only to an application-owned /api/agent facade."
        : "Next.js mounts Harness's HTTP routes on the application origin through withEve(config). Harness still runs as a separate durable backend runtime.";

  return `# Identity
You are ${projectName}'s durable backend agent, built with Harness's filesystem-first agent framework.

## Purpose
Help developers working on ${projectName} scaffold DDD modules, run architecture checks, sync deterministic registries, manage workflows, and understand the single-package application structure.

## Application Context
- This is one Bun package using ${frameworkDescription}, Better Auth, oRPC, and the selected database adapter.
- The project root is the Harness application root. Authored agent files live under \`agent/\`.
- UI code lives under \`src/\`; backend capabilities live under \`src/server/\`.
- ${integrationDescription}
- Run project and Harness commands from the project root.
- Hosted Vercel uses Vercel Sandbox. Other hosts use the installed just-bash interpreter, which provides a virtual filesystem and shell commands without host binaries or network isolation. Run \`bun run install:bootstrap\` to install its pinned dependency; startup never installs application packages.
- Quality gates: \`bun run typecheck\`, \`bun run lint\`, \`bun test\`, \`bun run build\`, \`ghostinit check\`, and \`ghostinit sync --check\`.

## Capabilities
- Scaffold modules via \`ghostinit add module <name>\`.
- Add use-cases, procedures, and actions.
- Sync registries, check architecture, and manage database migrations.
- Use the \`scaffold_module\`, \`check_architecture\`, \`sync_registries\`, \`list_modules\`, and \`db_migrate\` tools when appropriate.
- Load the \`ghostinit-workflow\` and \`module-design\` skills when relevant.

## Behavior
- Be concise but thorough.
- Ask clarifying questions one at a time.
- Before writing Harness code, read the relevant guide under \`node_modules/eve/docs/\`.
- Require human approval for sensitive actions.
- Do not leak secrets.
`;
}

function toSingleHarnessPath(path: string, framework: SingleHarnessFramework): string | undefined {
  if (!path.startsWith(HARNESS_APPLICATION_PREFIX)) return undefined;
  const relativePath = path.slice(HARNESS_APPLICATION_PREFIX.length);
  if (
    relativePath === "tests/harness-sandbox.test.ts" ||
    relativePath === "tests/harness-sandbox.node.mjs"
  )
    return relativePath;
  if (SINGLE_HARNESS_ROOT_FILES.has(relativePath)) {
    // TanStack Start already owns nitro.config.ts. Its composer injects the
    // same cross-platform resolver hook into that canonical config instead.
    return framework === "tanstack-start" ? undefined : relativePath;
  }
  return SINGLE_HARNESS_ROOT_PREFIXES.some((prefix) => relativePath.startsWith(prefix))
    ? relativePath
    : undefined;
}

function singleHarnessContent(
  path: string,
  content: string,
  projectName: string,
  framework: SingleHarnessFramework,
): string {
  if (path === "agent/instructions.md") {
    return singleHarnessInstructions(projectName, framework);
  }

  const rewritten = content
    .replaceAll("GhostInit monorepo", "GhostInit single-package application")
    .replaceAll("the GhostInit monorepo", "the GhostInit single-package application")
    .replaceAll("packages/modules/src/", "src/server/modules/")
    .replaceAll("packages/api/src/", "src/server/api/")
    .replaceAll(
      "cd apps/harness && bun install && bunx --no-install eve dev",
      "bunx --no-install eve dev",
    )
    .replaceAll("parent GhostInit project root", "GhostInit project root")
    .replaceAll("--env-file=../../.env.local", "--env-file=.env.local");

  if (framework === "tanstack-start" && path === "agent/skills/ghostinit-workflow.md") {
    return rewritten.replace(
      "Harness diagnostics: from the project root run bun run harness:dev; never run it beside integrated bun run dev",
      "Harness: run bun run harness:dev as the private backend for TanStack Start's authenticated /api/agent facade",
    );
  }

  return rewritten;
}

/**
 * Reuses the authored Harness surface while making the generated project root the
 * Harness application root. Package, tsconfig, README, and ignore files belong to
 * the standalone monorepo app and must not create a nested project in single
 * mode.
 */
export function singleHarnessFiles(
  projectName: string,
  runtime: "node" | "bun",
  framework: SingleHarnessFramework,
  selectedBilling: BillingProviderName[],
): TemplateFile[] {
  return mapSingleHarnessApplicationFiles(
    monorepoHarnessFiles(projectName, runtime, selectedBilling),
    projectName,
    framework,
  );
}

export function mapSingleHarnessApplicationFiles(
  sourceFiles: readonly TemplateFile[],
  projectName: string,
  framework: SingleHarnessFramework,
): TemplateFile[] {
  const files: TemplateFile[] = [];
  for (const sourceFile of sourceFiles) {
    const path = toSingleHarnessPath(sourceFile.path, framework);
    if (path === undefined) continue;
    files.push({
      path,
      content: singleHarnessContent(path, sourceFile.content, projectName, framework),
    });
  }
  return files;
}
