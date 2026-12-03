import { describe, it, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";
import { eve as harnessVersions } from "../../packages/versions/src/index.js";
import { harnessFiles } from "../../src/templates/harness";

describe("harness durable agent app template", () => {
  it("generates apps/harness/package.json with the catalog-pinned Harness stack", () => {
    const files = harnessFiles("demo-project");
    const source = files.find((f) => f.path === "apps/harness/package.json")?.content ?? "{}";
    const pkg = JSON.parse(source) as {
      dependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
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
    expect(agent).toContain("modelContextWindowTokens: 1_000_000");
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
