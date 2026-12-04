import { describe, expect, test } from "bun:test";
import { posix } from "node:path";
import { projectConfigSchema, type ProjectConfig } from "../../src/lib/config.js";
import { agentComponentFiles } from "../../src/templates/apps/fragments/agent/components.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import * as v from "../../src/templates/versions.js";

type Framework = "nextjs" | "tanstack-start";
type Mode = "monorepo" | "single";

function config(mode: Mode, framework: Framework, agent = true): ProjectConfig {
  return projectConfigSchema.parse({
    name: "agent-markdown",
    runtime: "bun",
    version: "0.1.0",
    mode,
    framework,
    database: "postgres",
    apps: ["web"],
    preset: "custom",
    auth: true,
    api: true,
    email: false,
    analytics: false,
    agent,
    i18n: true,
    billing: [],
    features: agent ? ["agent"] : [],
    cache: "none",
    deploy: "none",
  });
}

function read(files: ReturnType<typeof generateFiles>, path: string): string {
  const entry = files.find((candidate) => candidate.path === path);
  expect(entry, path).toBeDefined();
  return entry?.content ?? "";
}

function generateFiles(input: ProjectConfig) {
  return generateProjectFiles(input, { dryRun: true });
}

function webPaths(mode: Mode, framework: Framework) {
  const prefix = mode === "monorepo" ? "apps/web/" : "";
  return {
    css: `${prefix}${framework === "nextjs" ? "src/app/globals.css" : "src/styles/app.css"}`,
    manifest: `${prefix}package.json`,
  };
}

function sources(css: string, cssPath: string): string[] {
  return css
    .split(/\r?\n/)
    .filter((line) => line.startsWith("@source "))
    .map((line) => posix.normalize(posix.join(posix.dirname(cssPath), /"(.+)"/.exec(line)![1]!)));
}

describe("agent transcript Markdown", () => {
  for (const mode of ["monorepo", "single"] as const) {
    for (const framework of ["nextjs", "tanstack-start"] as const) {
      test(`${mode}/${framework} installs Streamdown and scans it from Tailwind`, () => {
        const files = generateFiles(config(mode, framework));
        const paths = webPaths(mode, framework);
        const manifest = JSON.parse(read(files, paths.manifest)) as {
          dependencies: Record<string, string>;
        };
        expect(manifest.dependencies.streamdown).toBe(v.eve.streamdown);
        expect(manifest.dependencies["@streamdown/code"]).toBe(v.eve["@streamdown/code"]);
        expect(sources(read(files, paths.css), paths.css)).toEqual([
          "node_modules/streamdown/dist/*.js",
          "node_modules/@streamdown/code/dist/*.js",
        ]);
      });

      test(`${mode}/${framework} leaves Streamdown out without the agent feature`, () => {
        const files = generateFiles(config(mode, framework, false));
        const paths = webPaths(mode, framework);
        const manifest = JSON.parse(read(files, paths.manifest)) as {
          dependencies: Record<string, string>;
        };
        expect(manifest.dependencies.streamdown).toBeUndefined();
        expect(manifest.dependencies["@streamdown/code"]).toBeUndefined();
        expect(sources(read(files, paths.css), paths.css)).toEqual([]);
      });
    }
  }

  for (const mode of ["monorepo", "single"] as const) {
    test(`${mode} transcript renders assistant text through AgentMarkdown`, () => {
      const files = agentComponentFiles(mode);
      const markdown = files.find(({ path }) => path.endsWith("/agent-markdown.tsx"));
      const transcript = files.find(({ path }) => path.endsWith("/agent-transcript.tsx"));
      expect(markdown, "agent-markdown").toBeDefined();
      expect(markdown?.content).toContain('import { Streamdown } from "streamdown";');
      expect(markdown?.content).toContain('import { code } from "@streamdown/code";');
      expect(markdown?.content).toContain('dir="auto"');
      expect(transcript?.content).toContain('import { AgentMarkdown } from "./agent-markdown";');
      expect(transcript?.content).toContain("<AgentMarkdown");
      expect(transcript?.content).not.toContain("<p dir=");
    });
  }
});
