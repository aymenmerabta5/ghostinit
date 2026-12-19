import { describe, it, expect } from "bun:test";
import {
  PROJECT_CONFIG_SCHEMA_URI,
  projectConfigSchema,
  projectDesiredConfigSchema,
  stateSchema,
} from "../../src/lib/config";
import { availableModes, billingProviders, availableDatabases } from "../../src/lib/addons";
import { APP_TARGETS } from "../../src/domain/project/choices";
import { runtime } from "../../packages/versions/src/index";

describe("projectConfigSchema", () => {
  it("accepts a valid Bun project config", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      runtime: "bun",
      version: "0.1.0",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid runtime", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      runtime: "deno",
      version: "0.1.0",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty name", () => {
    const result = projectConfigSchema.safeParse({
      name: "",
      runtime: "bun",
    });
    expect(result.success).toBe(false);
  });

  it("defaults to monorepo + [] billing + [] features + postgres", () => {
    const parsed = projectConfigSchema.parse({ name: "my-app" });
    expect(parsed.mode).toBe("monorepo");
    expect(parsed.billing).toEqual([]);
    expect(parsed.features).toEqual([]);
    expect(parsed.database).toBe("postgres");
    expect(parsed.runtime).toBe("bun");
    expect(parsed.version).toBe("0.1.0");
  });

  it("accepts valid mode values", () => {
    for (const mode of availableModes) {
      const parsed = projectConfigSchema.parse({ name: "my-app", mode });
      expect(parsed.mode).toBe(mode);
    }
  });

  it("rejects invalid mode", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      mode: "invalid",
    });
    expect(result.success).toBe(false);
  });

  it("accepts single billing provider", () => {
    const parsed = projectConfigSchema.parse({ name: "my-app", billing: ["stripe"] });
    expect(parsed.billing).toEqual(["stripe"]);
  });

  it("accepts manual, Chargily, and one global provider", () => {
    for (const global of ["stripe", "paddle", "polar"]) {
      const billing = ["manual", "chargily", global];
      expect(projectConfigSchema.parse({ name: "my-app", billing }).billing).toEqual(billing);
    }
    expect(projectConfigSchema.parse({ name: "my-app", billing: ["manual"] }).billing).toEqual([
      "manual",
    ]);
  });

  it("rejects multiple global providers and the full provider registry", () => {
    for (const billing of [
      ["stripe", "polar"],
      ["stripe", "paddle"],
      ["polar", "paddle"],
      [...billingProviders],
    ]) {
      expect(projectConfigSchema.safeParse({ name: "my-app", billing }).success).toBe(false);
    }
  });

  it("rejects invalid billing provider", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      billing: ["invalid-provider"],
    });
    expect(result.success).toBe(false);
  });

  it("rejects explicit storage disablement for manual payment receipts", () => {
    expect(
      projectConfigSchema.safeParse({ name: "my-app", billing: ["manual"], storage: false })
        .success,
    ).toBe(false);
  });

  it("accepts valid features", () => {
    const parsed = projectConfigSchema.parse({ name: "my-app", features: ["agent"] });
    expect(parsed.features).toEqual(["agent"]);
    const parsed2 = projectConfigSchema.parse({ name: "my-app", features: ["agent", "i18n"] });
    expect(parsed2.features.sort() as string[]).toEqual(["agent", "i18n"].sort() as string[]);
  });

  it("canonicalises the legacy eve feature alias", () => {
    const parsed = projectConfigSchema.parse({ name: "my-app", features: ["eve", "i18n"] });
    expect(parsed.features.sort() as string[]).toEqual(["agent", "i18n"].sort() as string[]);
  });

  it("rejects invalid feature", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      features: ["billing"],
    });
    expect(result.success).toBe(false);
  });

  it("accepts valid database values", () => {
    for (const db of availableDatabases) {
      const parsed = projectConfigSchema.parse({ name: "my-app", database: db });
      expect(parsed.database).toBe(db);
    }
  });

  it("rejects invalid database", () => {
    const result = projectConfigSchema.safeParse({
      name: "my-app",
      database: "mysql",
    });
    expect(result.success).toBe(false);
  });

  it("accepts full flexible config", () => {
    const parsed = projectConfigSchema.parse({
      name: "my-app",
      mode: "single",
      billing: ["stripe", "chargily"],
      features: ["agent", "i18n"],
      database: "postgres",
    });
    expect(parsed.mode).toBe("single");
    expect(parsed.billing).toEqual(["stripe", "chargily"]);
    expect(parsed.features).toEqual(["agent", "i18n"]);
    expect(parsed.database).toBe("postgres");
  });

  it("preserves normalized storage, notification, remote flags, and jobs selections", () => {
    const parsed = projectConfigSchema.parse({
      name: "my-app",
      storage: true,
      notifications: true,
      featureFlags: "posthog",
      jobs: true,
    });
    expect(parsed.storage).toBe(true);
    expect(parsed.notifications).toBe(true);
    expect(parsed.featureFlags).toBe("posthog");
    expect(parsed.jobs).toBe(true);
    expect(projectConfigSchema.safeParse({ name: "my-app", featureFlags: "static" }).success).toBe(
      false,
    );
  });

  it("preserves name regex validation with new fields", () => {
    const result = projectConfigSchema.safeParse({
      name: "MyApp",
      mode: "monorepo",
      billing: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("stateSchema backward compat", () => {
  it("parses old state without new fields using defaults", () => {
    const oldState = {
      version: 1,
      project: {
        name: "my-app",
        runtime: "bun",
        version: "0.1.0",
      },
      checksums: {},
      generatedBy: "0.1.0",
      generatedAt: new Date().toISOString(),
    };
    const result = stateSchema.safeParse(oldState);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.project.mode).toBe("monorepo");
      expect(result.data.project.billing).toEqual([]);
      expect(result.data.project.features).toEqual([]);
      expect(result.data.project.database).toBe("postgres");
    }
  });

  it("parses new state with flexible fields", () => {
    const newState = {
      version: 1,
      project: {
        name: "my-app",
        runtime: "bun",
        version: "0.1.0",
        mode: "single",
        billing: ["stripe", "chargily"],
        features: ["eve"],
        database: "postgres",
      },
      checksums: {},
      generatedBy: "0.1.0",
      generatedAt: new Date().toISOString(),
    };
    const result = stateSchema.safeParse(newState);
    expect(result.success).toBe(true);
  });
});

describe("projectDesiredConfigSchema", () => {
  const base = {
    $schema: PROJECT_CONFIG_SCHEMA_URI,
    schemaVersion: 2 as const,
    name: "my-app",
    mode: "monorepo" as const,
    packageManager: { name: "bun" as const, version: runtime.bun },
    apps: [{ id: "web", target: "nextjs" as const, deploy: "none" as const }],
    backend: false,
    capabilities: {},
  };

  it("accepts a package-manager version persisted by an older CLI and migrates it", () => {
    // The version is persisted in ghostinit.config.json. Requiring the running
    // Bun literal made every project created under an older CLI unloadable
    // (IncompatibleSchemaError "does not match schemaVersion 2") after upgrade.
    for (const version of ["1.0.0", "1.4.0", "1.4.5-canary.1"]) {
      const parsed = projectDesiredConfigSchema.parse({
        ...base,
        packageManager: { name: "bun", version },
      });
      expect(parsed.packageManager).toEqual({ name: "bun", version: runtime.bun });
    }
  });

  it("rejects a non-semver package-manager version", () => {
    for (const version of ["latest", "1.4", "", "bun"]) {
      const result = projectDesiredConfigSchema.safeParse({
        ...base,
        packageManager: { name: "bun", version },
      });
      expect(result.success, version).toBe(false);
    }
  });

  it("keeps the app target enum aligned with the domain APP_TARGETS", () => {
    for (const target of APP_TARGETS) {
      const result = projectDesiredConfigSchema.safeParse({
        ...base,
        apps: [{ id: "web", target, deploy: "none" }],
      });
      expect(result.success, target).toBe(true);
    }
    expect(
      projectDesiredConfigSchema.safeParse({
        ...base,
        apps: [{ id: "web", target: "not-a-target", deploy: "none" }],
      }).success,
    ).toBe(false);
  });
});
