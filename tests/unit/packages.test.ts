import { describe, it, expect } from "bun:test";
import { packageFiles } from "../../src/templates/packages";
import { configPackageFiles } from "../../src/templates/packages/config";

describe("packages template", () => {
  it("includes new database env vars in config", () => {
    const files = packageFiles();
    const env = files.find((f) => f.path === "packages/config/src/server-schema.ts")?.content ?? "";
    expect(env).toContain("POSTGRES_PASSWORD");
    expect(env).toContain("DATABASE_SSL");
    expect(env).toContain("DATABASE_POOL_SIZE");
  });

  it("derives BETTER_AUTH schema from the audience capability selection", () => {
    const audience = { framework: "nextjs", hasWeb: true, hasMobile: false, hasDesktop: false };
    const schemaOf = (capabilities?: {
      auth?: boolean;
      featureFlags?: boolean;
    }): { schema: string; runtime: string } => {
      const files = configPackageFiles("nextjs", "none", false, {
        ...audience,
        ...(capabilities ? { capabilities } : {}),
      });
      return {
        schema: files.find((f) => f.path === "packages/config/src/server-schema.ts")?.content ?? "",
        runtime: files.find((f) => f.path === "packages/config/src/server.ts")?.content ?? "",
      };
    };

    const noAuth = schemaOf({ auth: false, featureFlags: false });
    expect(noAuth.schema).not.toContain("BETTER_AUTH_SECRET");
    expect(noAuth.schema).not.toContain("BETTER_AUTH_URL");
    expect(noAuth.runtime).not.toContain("BETTER_AUTH_SECRET");
    expect(noAuth.runtime).not.toContain("BETTER_AUTH_URL");

    // Feature flags share the secret but never the auth URL.
    const flagsOnly = schemaOf({ auth: false, featureFlags: true });
    expect(flagsOnly.schema).toContain("BETTER_AUTH_SECRET");
    expect(flagsOnly.schema).not.toContain("BETTER_AUTH_URL");
    expect(flagsOnly.runtime).toContain("BETTER_AUTH_SECRET");
    expect(flagsOnly.runtime).not.toContain("BETTER_AUTH_URL");

    const auth = schemaOf({ auth: true, featureFlags: false });
    expect(auth.schema).toContain("BETTER_AUTH_SECRET");
    expect(auth.schema).toContain("BETTER_AUTH_URL");

    // Legacy callers without a capability selection keep the auth-enabled contract.
    const legacy = schemaOf();
    expect(legacy.schema).toContain("BETTER_AUTH_SECRET");
    expect(legacy.schema).toContain("BETTER_AUTH_URL");
  });
});
