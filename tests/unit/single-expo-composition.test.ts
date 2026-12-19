import { describe, expect, test } from "bun:test";
import { projectConfigSchema } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import type { TemplateFile } from "../../src/templates/shared.js";
import {
  singleFiles,
  singlePackageJson,
  singlePackageJsonExpo,
  singlePackageJsonTanstack,
  singleTemplateFiles,
} from "../../src/templates/modes/single.js";

function generate(overrides: Record<string, unknown>): TemplateFile[] {
  return generateProjectFiles(
    projectConfigSchema.parse({
      name: "demo",
      mode: "single",
      framework: "nextjs",
      database: "postgres",
      preset: "custom",
      auth: true,
      api: true,
      email: false,
      analytics: false,
      notifications: false,
      billing: [],
      apps: ["mobile"],
      ...overrides,
    }),
  );
}

function paths(files: TemplateFile[]): Set<string> {
  return new Set(files.map((file) => file.path));
}

function content(files: TemplateFile[], path: string): string {
  const generated = files.find((candidate) => candidate.path === path);
  expect(generated, `missing generated file: ${path}`).toBeDefined();
  return generated?.content ?? "";
}

describe("single Expo server composition", () => {
  test("emits the settings route target and every native primitive it imports", () => {
    for (const database of ["postgres", "convex"] as const) {
      const files = generate({ database });
      const emitted = paths(files);
      expect(emitted.has("app/settings.tsx"), database).toBe(true);
      expect(emitted.has("src/features/settings/settings-screen.tsx"), database).toBe(true);
      expect(emitted.has("src/components/ui/alert.tsx"), database).toBe(true);
      expect(emitted.has("src/components/ui/skeleton.tsx"), database).toBe(true);
      // Derive the primitive set from the emitted imports so a new screen cannot
      // ship an @/components/ui import the Expo composer does not write.
      for (const emittedFile of files) {
        if (!/\.(ts|tsx)$/.test(emittedFile.path)) continue;
        for (const match of emittedFile.content.matchAll(/@\/components\/ui\/([a-z0-9-]+)/g)) {
          const primitive = match[1];
          expect(
            emitted.has(`src/components/ui/${primitive}.tsx`) ||
              emitted.has(`src/components/ui/${primitive}.ts`),
            `${database}: ${emittedFile.path} imports missing @/components/ui/${primitive}`,
          ).toBe(true);
        }
      }
    }
  });

  test("keeps Expo server auth framework-native", () => {
    const files = generate({});
    const server = content(files, "src/server/auth/index.ts");
    expect(server).not.toContain("better-auth/next-js");
    expect(server).not.toContain("nextCookies");
    expect(server).toContain("import { expo } from '@better-auth/expo';");
    expect(paths(files).has("src/server/auth/account-deletion.ts")).toBe(true);
  });

  test("generates the identity and admin composition the Expo screens call", () => {
    for (const database of ["postgres", "convex"] as const) {
      const files = generate({ database });
      const emitted = paths(files);
      expect(emitted.has("src/server/services/application/composition/identity.ts"), database).toBe(
        true,
      );
      expect(emitted.has("src/server/services/application/composition/admin.ts"), database).toBe(
        true,
      );
      const contract = content(files, "src/server/api/contract.ts");
      expect(contract, database).toContain("identity: identityContract");
      expect(contract, database).toContain("adminUsers: {");
      expect(contract, database).toContain("me: meContract");
      const router = content(files, "src/server/api/router.ts");
      expect(router, database).toContain("adminUsers: {");
      expect(router, database).toContain("identity: createIdentityProcedures<ApiContext>()");
    }
  });

  test("declares the Convex client for desktop even without auth", () => {
    const files = generate({
      apps: ["desktop"],
      preset: "frontend",
      database: "convex",
      auth: false,
      api: false,
    });
    const manifest = JSON.parse(content(files, "package.json")) as {
      dependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    expect(manifest.dependencies?.convex).toBeDefined();
    expect(manifest.scripts?.["convex:codegen"]).toBe("convex codegen");
  });

  test("does not emit the PDF endpoint without the API context", () => {
    const files = generate({ apps: ["web"], auth: false, api: false, pdf: true });
    expect(paths(files).has("src/app/api/pdf/route.ts")).toBe(false);
    // The endpoint is the only consumer of the client hook and its tracing
    // include, so neither may survive when the API capability is absent.
    expect(paths(files).has("src/hooks/usePdf.ts")).toBe(false);
    expect(content(files, "next.config.ts")).not.toContain("outputFileTracingIncludes");
  });

  test("emits no jobs client when the jobs procedures are not selected", () => {
    const files = generate({
      apps: ["web"],
      auth: false,
      api: false,
      jobs: true,
      jobsUserFacingApi: true,
    });
    expect(paths(files).has("src/features/jobs/page.tsx")).toBe(false);
    expect(paths(files).has("src/features/jobs/queries.ts")).toBe(false);
  });

  test("declares no unused suspension flag when only auth is selected", () => {
    const files = generate({ database: "none" });
    const context = content(files, "src/server/api/context.ts");
    expect(context).toContain("const verifiedSession");
    expect(context).not.toContain("suspended");
  });

  test("the compatibility barrel re-exports every public single entry", () => {
    expect(typeof singleFiles).toBe("function");
    expect(typeof singleTemplateFiles).toBe("function");
    expect(typeof singlePackageJson).toBe("function");
    expect(typeof singlePackageJsonTanstack).toBe("function");
    expect(typeof singlePackageJsonExpo).toBe("function");
  });
});
