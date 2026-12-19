import { describe, expect, it } from "bun:test";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import { buildProjectGenerationPlan } from "../../src/templates/default.js";

/**
 * Auth is a standalone capability: a project can select authentication
 * without the oRPC/OpenAPI transport. The better-auth HTTP handler must still
 * be emitted, otherwise the generated sign-in pages and auth client 404.
 */
describe("auth without API transport generation", () => {
  function generate(framework: "nextjs" | "tanstack-start", database: "postgres" | "convex") {
    const resolution = resolveCreateConfig({
      name: "auth-without-transport",
      runtime: "bun",
      mode: "monorepo",
      framework,
      database,
      databaseWasExplicit: true,
      preset: "custom",
      billing: [],
      features: [],
      apps: ["web"],
      cache: "none",
      deploy: "none",
      withAuth: true,
      withApi: false,
    });
    if (!resolution.ok) throw new Error(resolution.message);
    return buildProjectGenerationPlan(resolution.resolvedConfig, {
      desiredConfig: resolution.desiredConfig,
    });
  }

  for (const framework of ["nextjs", "tanstack-start"] as const) {
    for (const database of ["postgres", "convex"] as const) {
      it(`emits the auth handler and sign-in pages for ${framework}/${database}`, () => {
        const paths = new Set(generate(framework, database).files.map((f) => f.physicalPath));
        const authHandler =
          framework === "nextjs"
            ? "apps/web/src/app/api/auth/[...all]/route.ts"
            : "apps/web/src/routes/api/auth/$.ts";
        const signIn =
          framework === "nextjs"
            ? "apps/web/src/app/auth/sign-in/page.tsx"
            : "apps/web/src/routes/auth/sign-in.tsx";
        expect(paths.has(authHandler), authHandler).toBe(true);
        expect(paths.has(signIn), signIn).toBe(true);
        if (framework === "tanstack-start") {
          expect(paths.has("apps/web/src/server/http/auth.server.ts")).toBe(true);
          expect(paths.has("apps/web/src/routes/api/rpc/$.ts")).toBe(false);
        } else {
          expect(paths.has("apps/web/src/app/api/rpc/[...path]/route.ts")).toBe(false);
        }
      });
    }
  }
});
