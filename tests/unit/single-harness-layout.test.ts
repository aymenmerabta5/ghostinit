import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { eve as harnessVersions } from "../../packages/versions/src/index.js";
import type { ProjectConfig } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import { mapSingleHarnessApplicationFiles } from "../../src/templates/modes/single/harness.js";

function config(
  mode: "monorepo" | "single",
  framework: "nextjs" | "tanstack-start",
): ProjectConfig {
  return {
    name: `harness-layout-${mode}-${framework}`,
    runtime: "bun",
    version: "0.1.0",
    mode,
    preset: "custom",
    auth: true,
    api: true,
    email: false,
    analytics: false,
    agent: true,
    i18n: false,
    pdf: false,
    messaging: false,
    storage: false,
    notifications: false,
    featureFlags: "none",
    jobs: false,
    cache: "none",
    deploy: "none",
    billing: [],
    features: ["agent"],
    database: "postgres",
    framework,
    apps: ["web"],
  } as ProjectConfig;
}

describe("single-mode Harness application root", () => {
  for (const framework of ["nextjs", "tanstack-start"] as const) {
    test(`${framework} keeps the project root as the Harness app root`, () => {
      const files = generateProjectFiles(config("single", framework), {
        dryRun: true,
        validate: true,
      });
      const paths = new Set(files.map((file) => file.path));
      const manifest = JSON.parse(
        files.find((file) => file.path === "package.json")?.content ?? "{}",
      ) as {
        dependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };

      expect(paths).toContain("package.json");
      expect(paths).toContain("agent/agent.ts");
      expect(paths).toContain("agent/instructions.md");
      expect(paths).toContain("agent/channels/harness.ts");
      expect(paths).toContain("agent/tools/scaffold_module.ts");
      expect(paths).not.toContain("agent/package.json");
      expect(paths).not.toContain("agent/tsconfig.json");
      expect(paths).not.toContain("agent/README.md");
      expect(paths).not.toContain("agent/.gitignore");
      expect(paths).not.toContain("agent/.vercelignore");
      expect([...paths].some((path) => path.startsWith("agent/agent/"))).toBe(false);
      expect([...paths].some((path) => path.startsWith("apps/harness/"))).toBe(false);
      expect(manifest.dependencies?.eve).toBe(harnessVersions.eve);
      expect(manifest.scripts?.["harness:build"]).toBe(
        framework === "tanstack-start" ? "bun scripts/harness-command.mjs build" : "eve build",
      );
      expect(manifest.scripts?.["harness:dev"]).toBe("node scripts/harness-dev.mjs");
      expect(manifest.scripts?.["harness:start"]).toBe(
        framework === "tanstack-start"
          ? "bun scripts/harness-command.mjs start"
          : "node .output/server/index.mjs",
      );

      const instructions = files.find((file) => file.path === "agent/instructions.md")?.content;
      const readme = files.find((file) => file.path === "README.md")?.content;
      const authoredHarnessSurface = files
        .filter(
          (file) =>
            file.path.startsWith("agent/") ||
            file.path.startsWith("evals/") ||
            file.path.startsWith("examples/") ||
            file.path.startsWith("lib/"),
        )
        .map((file) => file.content)
        .join("\n");
      expect(instructions).toBeDefined();
      expect(readme).toBeDefined();
      expect(instructions).not.toMatch(/apps\/harness|monorepo/i);
      expect(readme).not.toMatch(/apps\/harness|monorepo/i);
      expect(authoredHarnessSurface).not.toMatch(/apps\/harness|monorepo/i);
      expect(authoredHarnessSurface).not.toContain("packages/modules/src/");
      expect(authoredHarnessSurface).not.toContain("packages/api/src/");
      expect(authoredHarnessSurface).not.toContain("--env-file=../../.env.local");
      expect(instructions).toContain("project root is the Harness application root");
      expect(readme).toContain("project root is the Harness application root");

      if (framework === "nextjs") {
        const nextConfig = files.find((file) => file.path === "next.config.ts")?.content ?? "";
        const nitroConfig = files.find((file) => file.path === "nitro.config.mjs")?.content ?? "";
        expect(nextConfig).toContain("withEve(config)");
        expect(nextConfig).not.toContain("harnessRoot");
        expect(nitroConfig).toContain("ghostinit:harness-import-resolver");
      } else {
        const viteConfig = files.find((file) => file.path === "vite.config.ts")?.content ?? "";
        const nitroConfig = files.find((file) => file.path === "nitro.config.ts")?.content ?? "";
        const harnessCommand =
          files.find((file) => file.path === "scripts/harness-command.mjs")?.content ?? "";
        expect(viteConfig).not.toContain("withEve");
        expect(viteConfig).toMatch(/process\.env\.GHOSTINIT_HARNESS_RUNTIME === ["']1["']/);
        expect(viteConfig).toContain("if (isHarnessRuntime) return { plugins: [] }");
        expect(viteConfig).not.toContain(
          "import { tanstackStart } from '@tanstack/react-start/plugin/vite'",
        );
        expect(viteConfig).toContain("import('@tanstack/react-start/plugin/vite')");
        expect(paths).not.toContain("nitro.config.mjs");
        expect(nitroConfig).toContain("ghostinit:harness-import-resolver");
        expect(harnessCommand).toContain('GHOSTINIT_HARNESS_RUNTIME: "1"');
        expect(harnessCommand).toContain('resolve(ROOT, ".eve", "runtime-output")');
        expect(harnessCommand).toContain('resolve(ROOT, "vite.config.ts")');
        expect(harnessCommand).toContain('"vite-config-backup-" + randomUUID()');
        expect(harnessCommand).toContain("assertInsideRoot(WEB_OUTPUT)");
        expect(harnessCommand).toContain("renameSync(stagedHarnessOutput, HARNESS_OUTPUT)");
        expect(readme).toContain("standalone Harness backend");
        expect(authoredHarnessSurface).toContain(
          "private backend for TanStack Start's authenticated /api/agent facade",
        );
        expect(authoredHarnessSurface).not.toContain("integrated bun run dev");
      }
    });
  }

  test("maps only Harness authored-root files and preserves root support directories", () => {
    const files = mapSingleHarnessApplicationFiles(
      [
        { path: "apps/harness/package.json", content: "{}" },
        { path: "apps/harness/tsconfig.json", content: "{}" },
        { path: "apps/harness/README.md", content: "ignored" },
        { path: "apps/harness/nitro.config.mjs", content: "nitro" },
        { path: "apps/harness/agent/agent.ts", content: "agent" },
        { path: "apps/harness/evals/smoke.ts", content: "eval" },
        { path: "apps/harness/examples/schedule.ts", content: "example" },
        { path: "apps/harness/lib/shared.ts", content: "lib" },
      ],
      "demo",
      "nextjs",
    );

    expect(files.map((file) => file.path)).toEqual([
      "nitro.config.mjs",
      "agent/agent.ts",
      "evals/smoke.ts",
      "examples/schedule.ts",
      "lib/shared.ts",
    ]);
  });

  test("Expo applies the single-mode Harness rewrites instead of raw path relocation", () => {
    const base = config("single", "nextjs");
    const files = generateProjectFiles(
      { ...base, name: "harness-layout-expo", apps: ["mobile"] },
      { dryRun: true, validate: true },
    );
    const paths = new Set(files.map((file) => file.path));

    expect(paths).toContain("agent/agent.ts");
    expect(paths).toContain("agent/instructions.md");
    expect(paths).toContain("agent/tsconfig.json");
    expect(paths).toContain("nitro.config.mjs");
    expect(paths).toContain("examples/schedules/sync-check.ts");
    expect(paths).not.toContain("agent/package.json");
    expect(paths).not.toContain("agent/README.md");
    expect(paths).not.toContain("agent/.gitignore");
    expect(paths).not.toContain("agent/.vercelignore");
    expect([...paths].some((path) => path.startsWith("apps/harness/"))).toBe(false);

    const authoredHarnessSurface = files
      .filter(
        (file) =>
          file.path.startsWith("agent/") ||
          file.path.startsWith("evals/") ||
          file.path.startsWith("examples/") ||
          file.path.startsWith("lib/"),
      )
      .map((file) => file.content)
      .join("\n");
    expect(authoredHarnessSurface).not.toMatch(/apps\/harness|monorepo/i);
    expect(authoredHarnessSurface).not.toContain("workspace:*");
    expect(authoredHarnessSurface).not.toContain("--env-file=../../.env.local");
    expect(authoredHarnessSurface).not.toContain("../../scripts/harness-dev.mjs");

    const instructions = files.find((file) => file.path === "agent/instructions.md")?.content ?? "";
    expect(instructions).toContain("Expo Router with React Native");
    expect(instructions).toContain("project root is the Harness application root");
  });

  test("leaves the monorepo Harness application layout unchanged", () => {
    const files = generateProjectFiles(config("monorepo", "nextjs"), {
      dryRun: true,
      validate: true,
    });
    const paths = new Set(files.map((file) => file.path));
    const nextConfig = files.find((file) => file.path === "apps/web/next.config.ts")?.content ?? "";

    expect(paths).toContain("apps/harness/package.json");
    expect(paths).toContain("apps/harness/tsconfig.json");
    expect(paths).toContain("apps/harness/README.md");
    expect(paths).toContain("apps/harness/nitro.config.mjs");
    expect(paths).toContain("apps/harness/agent/agent.ts");
    expect(paths).not.toContain("agent/agent.ts");
    expect(nextConfig).toContain('eveRoot: "../harness"');
  });
});

const harnessPackageRoot = resolve(import.meta.dir, "../../node_modules/eve");

test("Harness's real resolver recognizes the generated single application root", async () => {
  const packageJson = JSON.parse(
    readFileSync(join(harnessPackageRoot, "package.json"), "utf8"),
  ) as {
    version?: string;
  };
  expect(packageJson.version).toBe(harnessVersions.eve);

  const projectModule = (await import(
    pathToFileURL(join(harnessPackageRoot, "dist/src/discover/project.js")).href
  )) as {
    resolveDiscoveryProject(
      startPath: string,
      options: { source: unknown },
    ): Promise<{ agentRoot: string; appRoot: string; layout: string }>;
  };
  const projectSourceModule = (await import(
    pathToFileURL(join(harnessPackageRoot, "dist/src/discover/project-source.js")).href
  )) as {
    createMemoryProjectSource(input: { files: Readonly<Record<string, string>> }): unknown;
  };

  for (const framework of ["nextjs", "tanstack-start"] as const) {
    const generated = generateProjectFiles(config("single", framework), {
      dryRun: true,
      validate: true,
    });
    const applicationRoot = resolve(`C:/ghostinit-harness-${framework}`);
    const source = projectSourceModule.createMemoryProjectSource({
      files: Object.fromEntries(
        generated.map((file) => [join(applicationRoot, file.path), file.content]),
      ),
    });
    for (const startPath of [applicationRoot, join(applicationRoot, "agent")]) {
      const resolved = await projectModule.resolveDiscoveryProject(startPath, { source });
      expect(resolved).toEqual({
        agentRoot: join(applicationRoot, "agent"),
        appRoot: applicationRoot,
        layout: "nested",
      });
    }
  }
});
