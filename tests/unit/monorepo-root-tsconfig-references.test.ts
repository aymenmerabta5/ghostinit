import { describe, expect, test } from "bun:test";
import { projectConfigSchema, type ProjectConfig } from "../../src/lib/config.js";
import {
  filterRootTsConfigProjectReferences,
  monorepoFiles,
} from "../../src/templates/modes/monorepo/index.js";
import { rootTsConfig } from "../../src/templates/root/config.js";
import type { TemplateFile } from "../../src/templates/shared.js";

function config(partial: Partial<ProjectConfig>): ProjectConfig {
  return projectConfigSchema.parse({
    name: "root-references",
    runtime: "bun",
    version: "0.1.0",
    mode: "monorepo",
    framework: "nextjs",
    database: "postgres",
    apps: ["web"],
    preset: "custom",
    cache: "none",
    deploy: "none",
    auth: false,
    api: false,
    email: false,
    analytics: false,
    agent: false,
    i18n: false,
    pdf: false,
    messaging: false,
    storage: false,
    notifications: false,
    featureFlags: "none",
    jobs: false,
    billing: [],
    features: [],
    ...partial,
  });
}

function file(path: string, content = ""): TemplateFile {
  return { path, content };
}

function root(references: string[]): TemplateFile {
  return file(
    "tsconfig.json",
    `${JSON.stringify({ references: references.map((path) => ({ path })) }, null, 2)}\n`,
  );
}

function referencesOf(files: TemplateFile[]): string[] {
  const config = files.find((entry) => entry.path === "tsconfig.json");
  if (!config) throw new Error("Missing root tsconfig.json");
  return (
    (JSON.parse(config.content) as { references?: Array<{ path: string }> }).references?.map(
      (entry) => entry.path,
    ) ?? []
  );
}

describe("monorepo root tsconfig project references", () => {
  test("the root template includes every app and no project without a tsconfig", () => {
    const references = referencesOf([rootTsConfig()]);
    expect(references).toEqual(expect.arrayContaining(["apps/web", "apps/mobile", "apps/desktop"]));
    expect(references).not.toContain("packages/typescript-config");
  });

  test("references are filtered against emitted tsconfig projects", () => {
    const filtered = filterRootTsConfigProjectReferences([
      root([
        "packages/config",
        "packages/billing",
        "packages/typescript-config",
        "./packages/kernel/",
        "apps/web",
        "apps/mobile",
        "apps/desktop",
      ]),
      file("packages/config/tsconfig.json"),
      file("packages/kernel/tsconfig.json"),
      // Emitted files alone are not a project: this workspace has no tsconfig.
      file("packages/typescript-config/base.json"),
      file("apps/web/tsconfig.json"),
      file("apps/desktop/tsconfig.json"),
    ]);

    expect(referencesOf(filtered)).toEqual([
      "packages/config",
      "./packages/kernel/",
      "apps/web",
      "apps/desktop",
    ]);
  });

  test("a root config without references is left untouched", () => {
    const files = [file("tsconfig.json", JSON.stringify({ compilerOptions: { noEmit: true } }))];
    expect(filterRootTsConfigProjectReferences(files)).toEqual(files);
  });

  test("a generated project references only selected, emitted apps and packages", () => {
    const files = monorepoFiles(config({ apps: ["web", "desktop"] }));
    const references = referencesOf(files);
    expect(references).toContain("apps/web");
    expect(references).toContain("apps/desktop");
    expect(references).not.toContain("apps/mobile");
    expect(references).not.toContain("packages/auth");
    expect(references).not.toContain("packages/billing");
    expect(references).not.toContain("packages/typescript-config");

    const projects = new Set(
      files
        .map((entry) => entry.path)
        .filter((path) => path.endsWith("/tsconfig.json"))
        .map((path) => path.slice(0, -"/tsconfig.json".length)),
    );
    for (const reference of references) {
      expect(projects.has(reference), `${reference} must be emitted`).toBe(true);
    }
  });
});
