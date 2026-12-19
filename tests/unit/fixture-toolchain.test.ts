import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { relative, resolve } from "node:path";
import { runtime, typescript } from "../../packages/versions/src/index.js";
import { FIXTURE_PLANS, FIXTURE_ROOT } from "../../scripts/test-fixtures.js";

describe("committed compatibility fixture toolchains", () => {
  for (const plan of FIXTURE_PLANS) {
    const fixture = relative(FIXTURE_ROOT, plan.directory).replaceAll("\\", "/");
    test(`${fixture} uses Bun ${runtime.bun}, TypeScript ${typescript.typescript}, and a matching lock root`, () => {
      const directory = plan.directory;
      const pkg = JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8")) as {
        name: string;
        packageManager?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const lock = Bun.JSONC.parse(readFileSync(resolve(directory, "bun.lock"), "utf8")) as {
        workspaces: {
          "": {
            name: string;
            dependencies?: Record<string, string>;
            devDependencies?: Record<string, string>;
          };
        };
        packages: Record<string, unknown>;
      };
      expect(pkg.packageManager).toBe(`bun@${runtime.bun}`);
      expect(pkg.devDependencies?.typescript).toBe(typescript.typescript);
      expect(pkg.devDependencies?.["@typescript/native-preview"]).toBeUndefined();
      if (fixture === "drizzle-betterauth-orpc") {
        expect(pkg.dependencies?.["bun-types"]).toBe(runtime.bun);
        expect(lock.workspaces[""].dependencies?.["bun-types"]).toBe(runtime.bun);
      }
      const previewPackages = Object.keys(lock.packages).filter(
        (packageName) =>
          packageName === "@typescript/native-preview" ||
          packageName.startsWith("@typescript/native-preview-"),
      );
      expect(previewPackages).toEqual([]);
      expect(lock.workspaces[""].name).toBe(pkg.name);
      expect(lock.workspaces[""].dependencies ?? {}).toEqual(pkg.dependencies ?? {});
      expect(lock.workspaces[""].devDependencies ?? {}).toEqual(pkg.devDependencies ?? {});
    });
  }

  test("every committed fixture directory is installed and audited by a plan", () => {
    // A new fixture directory that is not bound to FIXTURE_PLANS would never be
    // installed or audited, while `bun run test:fixtures` still reported success.
    const planned = FIXTURE_PLANS.map((plan) =>
      relative(FIXTURE_ROOT, plan.directory).replaceAll("\\", "/"),
    ).sort();
    const committed = readdirSync(FIXTURE_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(committed).toEqual(planned);
  });
});
