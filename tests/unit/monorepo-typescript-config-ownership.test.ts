import { describe, expect, test } from "bun:test";
import { buildAddonInstallerMap } from "../../src/lib/addons.js";
import { appsComposerFiles } from "../../src/templates/modes/monorepo/apps-composer.js";
import { packagesComposerFiles } from "../../src/templates/modes/monorepo/packages-composer.js";

const addons = buildAddonInstallerMap({
  billing: [],
  features: [],
  database: "postgres",
  mode: "monorepo",
  framework: "nextjs",
  apps: ["web"],
  preset: "custom",
  cache: "none",
  deploy: "none",
  auth: false,
  api: false,
  email: false,
  analytics: false,
});

function typescriptConfigPaths(files: ReadonlyArray<{ path: string }>): string[] {
  return files
    .map((file) => file.path)
    .filter((path) => path.startsWith("packages/typescript-config/"))
    .sort();
}

describe("@repo/typescript-config has one canonical emitter", () => {
  test("the packages composer owns every shared preset", () => {
    const files = packagesComposerFiles("bun", "nextjs", "postgres", false, false, ["web"]);
    expect(typescriptConfigPaths(files)).toEqual([
      "packages/typescript-config/base.json",
      "packages/typescript-config/nextjs.json",
      "packages/typescript-config/package.json",
      "packages/typescript-config/react-library.json",
      "packages/typescript-config/tanstack.json",
    ]);
    const nextjs = JSON.parse(
      files.find((file) => file.path === "packages/typescript-config/nextjs.json")!.content,
    ) as { compilerOptions: { paths: Record<string, string[]> } };
    expect(nextjs.compilerOptions.paths["@repo/services/application"]).toEqual([
      "../../packages/services/src/application/index.ts",
    ]);
  });

  test("the apps composer only adds the app-specific Expo preset", () => {
    const files = appsComposerFiles("bun", addons, "nextjs", ["web"]);
    expect(typescriptConfigPaths(files)).toEqual(["packages/typescript-config/expo.json"]);
  });
});
