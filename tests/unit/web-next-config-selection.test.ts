import { describe, expect, test } from "bun:test";
import { buildAddonInstallerMap } from "../../src/lib/addons.js";
import { coreFiles } from "../../src/templates/apps/core.js";
import type { AddonInstallerMap } from "../../src/lib/addons.js";

function addons(
  selection: {
    auth?: boolean;
    api?: boolean;
    analytics?: boolean;
    email?: boolean;
    billing?: Array<"stripe" | "chargily" | "paddle" | "polar" | "manual">;
  } = {},
): AddonInstallerMap {
  return buildAddonInstallerMap({
    billing: selection.billing ?? [],
    features: [],
    database: "postgres",
    mode: "monorepo",
    framework: "nextjs",
    apps: ["web"],
    preset: "custom",
    cache: "none",
    deploy: "none",
    auth: selection.auth,
    api: selection.api,
    email: selection.email,
    analytics: selection.analytics,
  });
}

function nextConfig(map: AddonInstallerMap): string {
  const file = coreFiles("bun", false, false, map).find(
    (entry) => entry.path === "apps/web/next.config.ts",
  );
  if (!file) throw new Error("Missing apps/web/next.config.ts");
  return file.content;
}

function transpiledPackages(source: string): string[] {
  const match = source.match(/transpilePackages: \[([^\]]*)\]/);
  if (!match) throw new Error("Missing transpilePackages");
  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
}

describe("apps/web next.config follows capability selection", () => {
  test("disabled capabilities are not transpiled", () => {
    const packages = transpiledPackages(nextConfig(addons()));
    expect(packages).toContain("@repo/config");
    expect(packages).toContain("@repo/kernel");
    expect(packages).toContain("@repo/services");
    expect(packages).toContain("@repo/ui");
    expect(packages).not.toContain("@repo/analytics");
    expect(packages).not.toContain("@repo/api");
    expect(packages).not.toContain("@repo/auth");
    expect(packages).not.toContain("@repo/billing");
    expect(packages).not.toContain("@repo/email");
  });

  test("selected capabilities are transpiled", () => {
    const packages = transpiledPackages(
      nextConfig(
        addons({
          auth: true,
          api: true,
          analytics: true,
          email: true,
          billing: ["stripe"],
        }),
      ),
    );
    for (const name of [
      "@repo/analytics",
      "@repo/api",
      "@repo/auth",
      "@repo/billing",
      "@repo/email",
    ]) {
      expect(packages).toContain(name);
    }
  });

  test("PostHog rewrites and CSP source are omitted without analytics", () => {
    const source = nextConfig(addons());
    expect(source).not.toContain("/ingest");
    expect(source).not.toContain("us.i.posthog.com");
  });

  test("PostHog rewrites are ordered without an unreachable decide rule", () => {
    const source = nextConfig(addons({ analytics: true }));
    expect(source).toContain("https://us.i.posthog.com");
    expect(source).toContain('source: "/ingest/static/:path*"');
    expect(source).toContain('source: "/ingest/:path*"');
    expect(source).not.toContain('source: "/ingest/decide"');
    expect([...source.matchAll(/source: "\/ingest/g)]).toHaveLength(2);
  });
});
