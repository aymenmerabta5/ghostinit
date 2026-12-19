import { describe, it, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";
import { eve as harnessVersions } from "../../packages/versions/src/index.js";
import { harnessFiles } from "../../src/templates/harness";
import { integrateHarnessSecurityFiles } from "../../src/templates/harness/security/index.js";
import {
  serverRuntimeContent,
  serverSchemaContent,
} from "../../src/templates/packages/config-content.js";
import type { TemplateFile } from "../../src/templates/shared.js";

describe("harness durable agent app template", () => {
  it("generates apps/harness/package.json with the catalog-pinned Harness stack", () => {
    const files = harnessFiles("demo-project");
    const source = files.find((f) => f.path === "apps/harness/package.json")?.content ?? "{}";
    const pkg = JSON.parse(source) as {
      dependencies: Record<string, string>;
      overrides?: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.overrides).toBeUndefined();
    expect(pkg.dependencies.eve).toBe(harnessVersions.eve);
    expect(pkg.dependencies.ai).toBe(harnessVersions.ai);
    expect(pkg.dependencies["@vercel/connect"]).toBeUndefined();
    expect(pkg.dependencies.zod).toBeTruthy();
    expect(pkg.dependencies["@repo/database"]).toBe("workspace:*");
    expect(pkg.dependencies["@repo/workflows"]).toBe("workspace:*");
    expect(pkg.scripts.dev).toBeUndefined();
    expect(pkg.scripts.start).toBeUndefined();
    expect(pkg.scripts["dev:diagnostic"]).toBe("node ../../scripts/harness-dev.mjs");
    expect(pkg.scripts["start:diagnostic"]).toBe("node .output/server/index.mjs");
  });

  it("emits paired Harness format write and check scripts for generated production gates", () => {
    const files = harnessFiles("format-ready");
    const source = files.find((file) => file.path === "apps/harness/package.json")?.content ?? "{}";
    const pkg = JSON.parse(source) as { scripts?: Record<string, string> };

    expect(pkg.scripts?.format).toBe("oxfmt --write .");
    expect(pkg.scripts?.["format:check"]).toBe("oxfmt --check .");
  });

  it("emits the cross-platform Nitro import resolver required by Harness production builds", () => {
    const files = harnessFiles("cross-platform-build");
    const config =
      files.find((file) => file.path === "apps/harness/nitro.config.mjs")?.content ?? "";
    const manifest = JSON.parse(
      files.find((file) => file.path === "apps/harness/package.json")?.content ?? "{}",
    ) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };

    expect(parseSync("nitro.config.mjs", config).errors).toEqual([]);
    expect(config).not.toContain("process.platform");
    expect(config).toContain("statSync(candidate).isFile()");
    expect(config).not.toContain("existsSync");
    expect(config).toContain("fileURLToPath(source)");
    expect(config).toContain("isAbsolute(source)");
    expect(config).toContain("/^[A-Za-z]:[\\\\/]/.test(source)");
    for (const extension of [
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
    ]) {
      expect(config).toContain(JSON.stringify(extension));
    }
    expect(config).toContain('source === "eve" || source.startsWith("eve/")');
    expect(config).toContain("harnessRequire.resolve(source)");
    expect(config).toContain("plugins.some(");
    expect(config).toContain("name: HARNESS_RESOLVER_PLUGIN_NAME");
    expect(manifest.dependencies?.rollup).toBeUndefined();
    expect(manifest.dependencies?.vite).toBeUndefined();
    expect(manifest.devDependencies?.rollup).toBeUndefined();
    expect(manifest.devDependencies?.vite).toBeUndefined();
  });

  it("resolves only real absolute files and public Harness packages, idempotently", async () => {
    const root = mkdtempSync(join(tmpdir(), "ghostinit-harness-nitro-resolver-"));
    try {
      const files = harnessFiles("cross-platform-resolver-behavior");
      const source =
        files.find((file) => file.path === "apps/harness/nitro.config.mjs")?.content ?? "";
      const configPath = join(root, "nitro.config.mjs");
      const extensionlessPath = join(root, "entry");
      const entryPath = `${extensionlessPath}.ts`;
      const directoryPath = join(root, "directory");
      const harnessPackage = join(root, "node_modules", "eve");
      writeFileSync(configPath, source);
      writeFileSync(entryPath, "export const value = true;\n");
      mkdirSync(directoryPath);
      mkdirSync(harnessPackage, { recursive: true });
      writeFileSync(
        join(harnessPackage, "package.json"),
        `${JSON.stringify({ name: "eve", version: "0.0.0-test", exports: "./index.js" })}\n`,
      );
      writeFileSync(join(harnessPackage, "index.js"), "export {};\n");

      const loaded = (await import(
        `${pathToFileURL(configPath).href}?run=${crypto.randomUUID()}`
      )) as {
        default: {
          hooks: {
            "rollup:before"(
              nitro: unknown,
              config: {
                plugins?: Array<{ name?: string; resolveId?(source: string): string | null }>;
              },
            ): void;
          };
        };
      };
      const bundler: {
        plugins?: Array<{ name?: string; resolveId?(source: string): string | null }>;
      } = { plugins: [] };
      loaded.default.hooks["rollup:before"]({}, bundler);
      loaded.default.hooks["rollup:before"]({}, bundler);
      expect(bundler.plugins).toHaveLength(1);
      const resolveId = bundler.plugins?.[0]?.resolveId;
      expect(resolveId).toBeFunction();
      if (!resolveId) throw new Error("Missing generated resolver");
      expect(resolveId(extensionlessPath)).toBe(entryPath);
      expect(resolveId(pathToFileURL(extensionlessPath).href)).toBe(entryPath);
      expect(resolveId(entryPath)).toBe(entryPath);
      expect(resolveId(directoryPath)).toBeNull();
      expect(resolveId(pathToFileURL(directoryPath).href)).toBeNull();
      expect(resolveId(join(root, "missing"))).toBeNull();
      expect(resolveId("file://%invalid")).toBeNull();
      expect(resolveId("eve")).toBe(join(harnessPackage, "index.js"));
      expect(resolveId("react")).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("generates agent/agent.ts with defineAgent", () => {
    const files = harnessFiles("demo");
    const agent = files.find((f) => f.path === "apps/harness/agent/agent.ts")?.content ?? "";
    expect(agent).toContain("defineAgent");
    expect(agent).toContain("eve");
    expect(agent).toContain("anthropic/claude-sonnet-5");
    // Compilation must not fetch the AI Gateway catalog just to learn the
    // context window; dev/e2e startup works offline with the pinned value.
    expect(agent).toContain("modelContextWindowTokens: 1000000");
  });

  it("validates AI Gateway credentials at the first agent session, not at boot", () => {
    const files = harnessFiles("demo");
    const hook =
      files.find((f) => f.path === "apps/harness/agent/hooks/require-ai-gateway.ts")?.content ?? "";
    expect(hook).toContain('from "eve/hooks"');
    expect(hook).toContain('"session.started"');
    expect(hook).toContain("REPLACE_WITH");
    expect(hook).toContain("VERCEL_OIDC_TOKEN");
    // The lazy guard must not import the application config package: that
    // import is what used to take the whole app down at boot.
    expect(hook).not.toContain('from "@repo/config');
  });

  it("generates agent/instructions.md with project name", () => {
    const files = harnessFiles("my-app");
    const instr = files.find((f) => f.path === "apps/harness/agent/instructions.md")?.content ?? "";
    expect(instr).toContain("my-app");
    expect(instr).toContain("Identity");
    expect(instr).toContain("eve");
  });

  it("generates tools with defineTool and zod inputSchema", () => {
    const files = harnessFiles("demo");
    const scaffold =
      files.find((f) => f.path === "apps/harness/agent/tools/scaffold_module.ts")?.content ?? "";
    expect(scaffold).toContain("defineTool");
    expect(scaffold).toContain("eve/tools");
    expect(scaffold).toContain("inputSchema");
    expect(scaffold).toContain("zod");

    const check =
      files.find((f) => f.path === "apps/harness/agent/tools/check_architecture.ts")?.content ?? "";
    expect(check).toContain("defineTool");
    expect(check).toContain("ghostinit check");

    const sync =
      files.find((f) => f.path === "apps/harness/agent/tools/sync_registries.ts")?.content ?? "";
    expect(sync).toContain("defineTool");
    expect(sync).toContain("sync");
  });

  it("generates skills with SKILL.md markdown and description frontmatter", () => {
    const files = harnessFiles("demo");
    const workflow =
      files.find((f) => f.path === "apps/harness/agent/skills/ghostinit-workflow.md")?.content ??
      "";
    expect(workflow).toContain("description:");
    expect(workflow).toContain("GhostInit Workflow");
    expect(workflow).toContain("add module");
    expect(workflow).toContain("add use-case");

    const design =
      files.find((f) => f.path === "apps/harness/agent/skills/module-design.md")?.content ?? "";
    expect(design).toContain("description:");
    expect(design).toContain("DDD");
    expect(design).toContain("domain");
  });

  it("generates channels/harness.ts with eveChannel and auth", () => {
    const files = harnessFiles("demo");
    const channel =
      files.find((f) => f.path === "apps/harness/agent/channels/harness.ts")?.content ?? "";
    expect(channel).toContain("eveChannel");
    expect(channel).toContain("eve/channels/eve");
    expect(channel).toContain("localDev");
    expect(channel).toContain("placeholderAuth");
    expect(channel).not.toContain("vercelOidc");
  });

  it("generates schedules sync-check markdown with cron", () => {
    const files = harnessFiles("demo");
    const scheduleMd =
      files.find((f) => f.path === "apps/harness/agent/schedules/sync-check.md")?.content ?? "";
    expect(scheduleMd).toContain("cron:");
    expect(scheduleMd).toContain("0 * * * *");
    expect(scheduleMd).toContain("sync --check");
    expect(files.some((f) => f.path.includes("billing-renewal"))).toBe(false);
    expect(files.map((f) => f.path)).toContain("apps/harness/examples/schedules/sync-check.ts");
    expect(files.map((f) => f.path)).not.toContain(
      "apps/harness/agent/schedules/sync-check.example.ts",
    );
  });

  it("generates tsconfig, README, gitignore, vercelignore", () => {
    const files = harnessFiles("demo");
    const paths = files.map((f) => f.path);
    expect(paths).toContain("apps/harness/tsconfig.json");
    expect(paths).toContain("apps/harness/README.md");
    expect(paths).toContain("apps/harness/.gitignore");
    expect(paths).toContain("apps/harness/.vercelignore");

    const tsconfig = files.find((f) => f.path === "apps/harness/tsconfig.json")?.content ?? "";
    expect(tsconfig).toContain("#*");
    expect(tsconfig).toContain("agent");

    const readme = files.find((f) => f.path === "apps/harness/README.md")?.content ?? "";
    expect(readme).toContain("eve");
    expect(readme).toContain("bun run harness:dev");
    expect(readme).toContain("node_modules/eve/docs");
    expect(readme).toContain("AI_GATEWAY_API_KEY");
    expect(readme).toContain("HARNESS_INTERNAL_AUTH_SECRET");
  });

  it("contains 4+ tools", () => {
    const files = harnessFiles("demo");
    const toolFiles = files.filter((f) => f.path.includes("agent/tools/"));
    expect(toolFiles.length).toBeGreaterThanOrEqual(4);
  });

  it("contains 2+ skills", () => {
    const files = harnessFiles("demo");
    const skillFiles = files.filter((f) => f.path.includes("agent/skills/"));
    expect(skillFiles.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Harness application content follows the selected capabilities", () => {
  function integrated(
    database: "postgres" | "convex",
    framework: "nextjs" | "tanstack-start" = "nextjs",
  ): TemplateFile[] {
    const base = [
      ...harnessFiles("demo"),
      {
        path: "apps/web/src/proxy.ts",
        content: 'export const PROTECTED_PATHS = ["/dashboard"];\n',
      },
      { path: "packages/api/package.json", content: '{"exports":{}}\n' },
      { path: "packages/services/package.json", content: '{"exports":{}}\n' },
      { path: ".env.example", content: "EVE_NEXT_PRODUCTION_ORIGIN=\n" },
      { path: ".env.local", content: "EVE_NEXT_PRODUCTION_ORIGIN=\n" },
      ...(database === "postgres"
        ? [
            {
              path: "packages/database/src/schema/index.ts",
              content: 'import * as authSchema from "./auth";\n',
            },
          ]
        : [{ path: "convex/schema.ts", content: "export default defineSchema({\n});\n" }]),
    ];
    return integrateHarnessSecurityFiles(base, {
      auth: true,
      database,
      agent: true,
      framework,
      mode: "monorepo",
      web: true,
    });
  }

  function content(files: readonly TemplateFile[], path: string): string {
    return files.find((entry) => entry.path === path)?.content ?? "";
  }

  it("keeps the Drizzle migration tool only for Postgres", () => {
    const postgres = integrated("postgres");
    expect(postgres.some((entry) => entry.path === "apps/harness/agent/tools/db_migrate.ts")).toBe(
      true,
    );
    expect(content(postgres, "apps/harness/agent/instructions.md")).toContain("db_migrate");

    for (const database of ["convex"] as const) {
      const files = integrated(database);
      expect(files.some((entry) => entry.path === "apps/harness/agent/tools/db_migrate.ts")).toBe(
        false,
      );
      const instructions = content(files, "apps/harness/agent/instructions.md");
      expect(instructions).not.toContain("db_migrate");
      expect(instructions).not.toContain("Drizzle PG");
      expect(instructions).toContain("Convex");
      expect(content(files, "apps/harness/agent/skills/ghostinit-workflow.md")).toContain(
        "bunx convex dev",
      );
      expect(content(files, "apps/harness/agent/skills/module-design.md")).toContain("defineTable");
    }
  });

  it("describes the selected framework instead of always claiming Next.js", () => {
    const tanstack = content(
      integrated("postgres", "tanstack-start"),
      "apps/harness/agent/instructions.md",
    );
    expect(tanstack).toContain("TanStack Start (Vite)");
    expect(tanstack).not.toContain("Next.js App Router");
  });
});

describe("Harness server environment contract", () => {
  const options = {
    hasEmail: false,
    hasCache: false,
    hasNotifications: false,
    hasHarness: true,
  } as const;

  it("does not gate application boot on an AI Gateway key", () => {
    const schema = serverSchemaContent({ database: "postgres", ...options });
    expect(schema).toContain("AI_GATEWAY_API_KEY: z.preprocess");
    expect(schema).not.toContain('REPLACE_WITH_AI_GATEWAY_API_KEY").refine');
  });

  it("rejects placeholder Harness secrets and requires the Convex site origin", () => {
    const postgres = serverSchemaContent({ database: "postgres", ...options });
    expect(postgres).toContain(
      'HARNESS_INTERNAL_AUTH_SECRET: z.string().min(32).refine((value) => !value.startsWith("REPLACE_WITH")',
    );
    const convex = serverSchemaContent({ database: "convex", ...options });
    expect(convex).toContain("CONVEX_SITE_URL: z.string().url(),");
    expect(convex).not.toContain("CONVEX_SITE_URL: z.string().url().optional()");
  });

  it("enforces POSTGRES_PASSWORD when DATABASE_URL is absent", () => {
    const schema = serverSchemaContent({ database: "postgres", ...options });
    expect(schema).toContain("POSTGRES_PASSWORD: z.string().min(1).optional()");
    expect(schema).toContain("export function assertDatabaseCredentials");
    const runtime = serverRuntimeContent({ database: "postgres", ...options });
    expect(runtime).toContain("assertDatabaseCredentials(env);");
    const convexRuntime = serverRuntimeContent({ database: "convex", ...options });
    expect(convexRuntime).not.toContain("assertDatabaseCredentials");
  });
});
