import { file, type TemplateFile } from "../shared.js";
import * as v from "../versions.js";

export function harnessNitroResolverPreamble(typescript = false): string {
  const sourceType = typescript ? ": string" : "";
  const returnType = typescript ? ": string | null" : "";
  const candidateType = typescript ? ": string" : "";
  const booleanType = typescript ? ": boolean" : "";
  return `import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const HARNESS_RESOLVER_EXTENSIONS = [
  "",
  ".mjs",
  ".js",
  ".mts",
  ".ts",
  ".json",
  ".cjs",
  ".cts",
  ".tsx",
  ".jsx",
  ".node",
  ".wasm",
];
const HARNESS_RESOLVER_PLUGIN_NAME = "ghostinit:harness-import-resolver";
const harnessRequire = createRequire(import.meta.url);

function isHarnessImportFile(candidate${candidateType})${booleanType} {
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function resolveHarnessAbsoluteImport(source${sourceType})${returnType} {
  let path;
  if (source.startsWith("file://")) {
    try {
      path = fileURLToPath(source);
    } catch {
      return null;
    }
  } else if (isAbsolute(source) || /^[A-Za-z]:[\\\\/]/.test(source)) {
    path = source;
  } else {
    return null;
  }
  for (const extension of HARNESS_RESOLVER_EXTENSIONS) {
    const candidate = path + extension;
    if (isHarnessImportFile(candidate)) return candidate;
  }
  return null;
}
`;
}

export function harnessNitroResolverHooks(typescript = false): string {
  const sourceType = typescript ? ": string" : "";
  const externalRuleType = typescript ? ": string | RegExp" : "";
  const pluginType = typescript ? ": unknown" : "";
  return `  hooks: {
    "rollup:before"(_nitro, config) {
      // Harness's development hook preserves function externals but drops other forms.
      if (config.external && typeof config.external !== "function") {
        const external = (Array.isArray(config.external) ? config.external : [config.external])
          .map((entry${externalRuleType}) => typeof entry === "string" ? entry
            : new RegExp(entry.source, entry.flags.replace(/[gy]/g, "")));
        config.external = (source${sourceType}) => external.some((entry${externalRuleType}) =>
          typeof entry === "string" ? entry === source : entry.test(source),
        );
      }
      const plugins = Array.isArray(config.plugins) ? config.plugins : [];
      if (
        plugins.some(
          (plugin${pluginType}) =>
            typeof plugin === "object" &&
            plugin !== null &&
            Reflect.get(plugin, "name") === HARNESS_RESOLVER_PLUGIN_NAME,
        )
      ) {
        return;
      }
      plugins.unshift({
        name: HARNESS_RESOLVER_PLUGIN_NAME,
        resolveId(source${sourceType}) {
          const absolute = resolveHarnessAbsoluteImport(source);
          if (absolute) return absolute;
          if (source === "eve" || source.startsWith("eve/")) {
            try {
              return harnessRequire.resolve(source);
            } catch {
              return null;
            }
          }
          return null;
        },
      });
      config.plugins = plugins;
    },
  },`;
}

export function harnessNitroConfigContent(): string {
  return `${harnessNitroResolverPreamble()}
export default {
  preset: process.env.VERCEL ? "vercel" : "node-server",
${harnessNitroResolverHooks()}
};
`;
}

export function harnessNitroConfig(): TemplateFile {
  return file("apps/harness/nitro.config.mjs", harnessNitroConfigContent());
}

export function harnessTsconfig(): TemplateFile {
  return file(
    "apps/harness/tsconfig.json",
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2024",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2024"],
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
          resolveJsonModule: true,
          declaration: true,
          declarationMap: true,
          sourceMap: true,
          types: ["node"],
          paths: {
            "#*": ["./agent/*"],
            "#evals/*": ["./evals/*"],
            "@repo/*": ["../../packages/*/src"],
          },
          outDir: "./dist",
          rootDir: ".",
        },
        include: ["agent/**/*", "lib/**/*"],
        exclude: ["node_modules", "dist", ".eve"],
      },
      null,
      2,
    ) + "\n",
  );
}

export function harnessGitignore(): TemplateFile {
  return file("apps/harness/.gitignore", `node_modules\n.eve\ndist\n.env\n.env.local\n*.log\n`);
}
export function harnessVercelIgnore(): TemplateFile {
  return file("apps/harness/.vercelignore", `node_modules\n.eve\n`);
}
export function harnessReadme(projectName: string): TemplateFile {
  return file(
    "apps/harness/README.md",
    `# ${projectName} — Harness Durable Agent
Uses eve@${v.eve.eve} filesystem-first durable backend agents.
Agent directory: agent/agent.ts + instructions.md + tools/ + skills/ + channels/ + schedules/ + hooks/ + subagents/
Standalone diagnostic: from the repository root run bun run harness:dev
Integrated Next.js projects use the root bun run dev/build/start lifecycle. TanStack Start projects run the web app and this private Harness backend as separate processes, so use bun run dev for web and bun run harness:dev (or harness:start) for Harness.
Docs: node_modules/eve/docs/README.md

## Configuration
\`AI_GATEWAY_API_KEY\` is required before the agent can call a model. Set a real
AI Gateway key through your host secret manager; on Vercel, OIDC credentials
(\`VERCEL_OIDC_TOKEN\`) can replace the static key. The generated placeholder is
rejected. The web application still boots without the key: the first agent
session validates it (\`agent/hooks/require-ai-gateway.ts\`) and fails closed.

\`HARNESS_INTERNAL_AUTH_SECRET\` must be a real 32+ character secret shared by the
web facade, the lifecycle callback, and the Harness channel. \`.env.local\` mints
one automatically; never deploy the \`.env.example\` placeholder.

On hosted Vercel, agent/sandbox.ts retains Vercel Sandbox. Other hosts use the
catalog-pinned just-bash interpreter, which provides a virtual filesystem and shell
commands without host binaries or network isolation. Runtime auto-installation is
disabled: install:bootstrap owns
the dependency graph and missing dependencies fail with setup guidance.
`,
  );
}
