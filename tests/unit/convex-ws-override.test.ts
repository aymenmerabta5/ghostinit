import { describe, expect, test } from "bun:test";
import { dependencyOverrides } from "../../packages/versions/src/index.js";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import { buildProjectGenerationPlan } from "../../src/templates/default.js";

function overrides(
  mode: "single" | "monorepo",
  framework: "nextjs" | "tanstack-start",
  database: "convex" | "none",
) {
  const resolution = resolveCreateConfig({
    name: "convex-ws-override",
    runtime: "bun",
    mode,
    framework,
    database,
    databaseWasExplicit: true,
    apps: ["web"],
    preset: "custom",
    billing: [],
    features: [],
    cache: "none",
    deploy: "none",
    withAuth: database === "convex",
    withApi: true,
  });
  if (!resolution.ok) throw new Error(resolution.message);
  const plan = buildProjectGenerationPlan(resolution.resolvedConfig, {
    desiredConfig: resolution.desiredConfig,
  });
  const root = plan.files.find((file) => file.physicalPath === "package.json");
  if (!root) throw new Error("Missing generated root manifest");
  return (JSON.parse(root.content) as { overrides?: Record<string, string> }).overrides ?? {};
}

describe("reviewed Convex WebSocket override scope", () => {
  for (const mode of ["single", "monorepo"] as const) {
    for (const framework of ["nextjs", "tanstack-start"] as const) {
      test(`${mode}/${framework} Convex floors ws on the reviewed advisory-fixed release`, () => {
        expect(overrides(mode, framework, "convex")).toEqual({ ws: dependencyOverrides.ws });
      });
      test(`${mode}/${framework} non-Convex projects keep the override scope empty`, () => {
        expect(overrides(mode, framework, "none")).toEqual({});
      });
    }
  }
});
