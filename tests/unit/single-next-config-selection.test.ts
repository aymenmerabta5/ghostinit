import { describe, expect, test } from "bun:test";
import type { ProjectConfig } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";

function config(analytics: boolean): ProjectConfig {
  return {
    name: "single-next-config",
    runtime: "bun",
    version: "0.1.0",
    mode: "single",
    billing: [],
    features: [],
    database: "postgres",
    framework: "nextjs",
    apps: ["web"],
    preset: "custom",
    auth: true,
    api: true,
    email: false,
    analytics,
  };
}

function nextConfig(analytics: boolean): string {
  const files = generateProjectFiles(config(analytics), { dryRun: true });
  return files.find(({ path }) => path === "next.config.ts")?.content ?? "";
}

describe("single-mode next.config follows capability selection", () => {
  test("PostHog rewrites and CSP source are omitted without analytics", () => {
    const source = nextConfig(false);
    expect(source).not.toContain("/ingest");
    expect(source).not.toContain("us.i.posthog.com");
    expect(source).toContain("connect-src 'self'");
  });

  test("PostHog rewrites and CSP source are emitted with analytics", () => {
    const source = nextConfig(true);
    expect(source).toContain("https://us.i.posthog.com");
    expect(source).toContain('source: "/ingest/static/:path*"');
    expect(source).toContain('source: "/ingest/:path*"');
    expect([...source.matchAll(/source: "\/ingest/g)]).toHaveLength(2);
  });
});
