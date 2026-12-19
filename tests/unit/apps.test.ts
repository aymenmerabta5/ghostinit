import { describe, it, expect } from "bun:test";
import { apiFiles } from "../../src/templates/apps/api";
import { appsFiles, tanstackStartFiles } from "../../src/templates/apps/index";
import { buildAddonInstallerMap, type AddonInstallerMap } from "../../src/lib/addons.js";

describe("apps/api template files", () => {
  it("mounts oRPC at /api/rpc/[...path] without colliding with explicit REST routes", () => {
    const files = apiFiles();
    const route =
      files.find((f) => f.path === "apps/web/src/app/api/rpc/[...path]/route.ts")?.content ?? "";
    expect(route).toContain("const rpcHandler = new RPCHandler(appRouter,");
    expect(route).toContain("new BodyLimitPlugin");
    expect(route).toContain(
      'rpcHandler.handle(toStandardApiRequest(request), { prefix: "/api/rpc", context })',
    );
    expect(route).not.toContain("OpenAPIHandler");
    expect(route).not.toContain("as unknown as");
    expect(route).not.toContain('prefix: "/api/api"');
  });

  it("mounts OpenAPI operations at /api/* and keeps explicit schema and health routes", () => {
    const files = apiFiles();
    const operations =
      files.find((file) => file.path === "apps/web/src/app/api/[...path]/route.ts")?.content ?? "";
    expect(operations).toContain("const openApiHandler = new OpenAPIHandler(appRouter,");
    expect(operations).toContain(
      "openApiHandler.handle(toStandardApiRequest(request), { context })",
    );
    expect(operations).not.toContain('prefix: "/api/rpc"');
    // The operations surface is development tooling, gated exactly like the spec route.
    expect(operations).toContain('process.env.NODE_ENV === "production"');
    expect(operations).toContain('process.env.ENABLE_OPENAPI === "false"');
    expect(files.some((f) => f.path === "apps/web/src/app/api/health/route.ts")).toBe(true);
    expect(files.some((f) => f.path === "apps/web/src/app/api/openapi/route.ts")).toBe(true);
    expect(files.some((f) => f.path === "apps/web/src/app/api/auth/[...all]/route.ts")).toBe(true);
  });

  it("keeps the auth handler when auth is selected without API transport", () => {
    const files = apiFiles({
      auth: { inUse: true },
      api: { inUse: false },
    } as AddonInstallerMap);
    expect(files.some((f) => f.path === "apps/web/src/app/api/auth/[...all]/route.ts")).toBe(true);
    expect(files.some((f) => f.path === "apps/web/src/app/api/rpc/[...path]/route.ts")).toBe(false);
    expect(files.some((f) => f.path === "apps/web/src/app/api/health/route.ts")).toBe(false);
  });
});

describe("web app composition with auth but no API transport", () => {
  function addons(framework: "nextjs" | "tanstack-start", api: boolean): AddonInstallerMap {
    return buildAddonInstallerMap({
      billing: [],
      features: [],
      database: "postgres",
      mode: "monorepo",
      framework,
      apps: ["web"],
      preset: "custom",
      cache: "none",
      deploy: "none",
      auth: true,
      api,
    });
  }

  for (const framework of ["nextjs", "tanstack-start"] as const) {
    it(`${framework} emits the auth handler and keeps transport routes API-gated`, () => {
      const files =
        framework === "nextjs"
          ? appsFiles("bun", addons(framework, false))
          : tanstackStartFiles("bun", addons(framework, false));
      const paths = new Set(files.map((f) => f.path));
      const authHandler =
        framework === "nextjs"
          ? "apps/web/src/app/api/auth/[...all]/route.ts"
          : "apps/web/src/routes/api/auth/$.ts";
      expect(paths.has(authHandler), authHandler).toBe(true);
      if (framework === "tanstack-start") {
        expect(paths.has("apps/web/src/server/http/auth.server.ts")).toBe(true);
        expect(paths.has("apps/web/src/routes/api/rpc/$.ts")).toBe(false);
      } else {
        expect(paths.has("apps/web/src/app/api/rpc/[...path]/route.ts")).toBe(false);
      }

      const both =
        framework === "nextjs"
          ? appsFiles("bun", addons(framework, true))
          : tanstackStartFiles("bun", addons(framework, true));
      const bothPaths = new Set(both.map((f) => f.path));
      expect(bothPaths.has(authHandler), authHandler).toBe(true);
      expect(
        bothPaths.has(
          framework === "nextjs"
            ? "apps/web/src/app/api/rpc/[...path]/route.ts"
            : "apps/web/src/routes/api/rpc/$.ts",
        ),
      ).toBe(true);
    });
  }
});
