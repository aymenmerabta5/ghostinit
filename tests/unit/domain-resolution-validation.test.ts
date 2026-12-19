import { describe, expect, test } from "bun:test";
import { runtime } from "../../packages/versions/src/index.js";
import {
  deepFreeze,
  PROJECT_CONFIG_SCHEMA_URI,
  resolveProjectConfig,
} from "../../src/domain/project/index.js";
import type { DesiredProjectConfig } from "../../src/domain/project/config.js";
import type { DesiredCapabilities } from "../../src/domain/capabilities/index.js";
import {
  CACHE_PROVIDERS as DOMAIN_CACHE_PROVIDERS,
  DATABASE_PROVIDERS as DOMAIN_DATABASE_PROVIDERS,
  DEPLOY_TARGETS as DOMAIN_DEPLOY_TARGETS,
  PROJECT_MODES as DOMAIN_PROJECT_MODES,
} from "../../src/domain/project/choices.js";
import {
  availableCacheProviders,
  availableDatabases,
  availableDeployTargets,
  availableModes,
} from "../../src/lib/addons.js";

function desired(
  overrides: {
    readonly mode?: DesiredProjectConfig["mode"];
    readonly apps?: DesiredProjectConfig["apps"];
    readonly backend?: DesiredProjectConfig["backend"];
    readonly capabilities?: DesiredCapabilities;
    readonly packageManager?: DesiredProjectConfig["packageManager"];
    readonly runtime?: DesiredProjectConfig["runtime"];
    readonly dependencySecurity?: unknown;
  } = {},
): DesiredProjectConfig {
  return {
    $schema: PROJECT_CONFIG_SCHEMA_URI,
    schemaVersion: 2,
    name: "demo",
    mode: overrides.mode ?? "single",
    ...(overrides.runtime === undefined ? {} : { runtime: overrides.runtime }),
    packageManager: overrides.packageManager ?? { name: "bun", version: runtime.bun },
    apps: overrides.apps ?? [{ id: "web", target: "nextjs", deploy: "none" }],
    backend: overrides.backend ?? {
      hostApp: "web",
      executionRuntime: "bun",
      database: "postgres",
    },
    capabilities: overrides.capabilities ?? {},
    ...(overrides.dependencySecurity === undefined
      ? {}
      : { dependencySecurity: overrides.dependencySecurity as never }),
  };
}

function malformedCapabilities(value: unknown): DesiredCapabilities {
  return value as DesiredCapabilities;
}

function expectTypedFailure(
  result: ReturnType<typeof resolveProjectConfig>,
  code: string,
  path?: string,
): void {
  expect(result.ok).toBe(false);
  expect(
    result.issues.some(
      (issue) =>
        issue.code === code &&
        issue.severity === "error" &&
        (path === undefined || issue.path === path),
    ),
    JSON.stringify(result.issues),
  ).toBe(true);
}

describe("V2 desired-state structural validation", () => {
  test("turns malformed capability selections into typed failures instead of crashing", () => {
    const cases: ReadonlyArray<{ readonly capabilities: unknown; readonly path: string }> = [
      { capabilities: { cache: "bogus" }, path: "/capabilities/cache" },
      {
        capabilities: { featureFlags: { provider: "static" } },
        path: "/capabilities/featureFlags/provider",
      },
      { capabilities: { jobs: true }, path: "/capabilities/jobs/userFacingApi" },
      { capabilities: { billing: true }, path: "/capabilities/billing/providers" },
      { capabilities: { transport: "yes" }, path: "/capabilities/transport" },
    ];

    for (const { capabilities, path } of cases) {
      const input = desired({ capabilities: malformedCapabilities(capabilities) });
      let result: ReturnType<typeof resolveProjectConfig> | undefined;
      expect(() => {
        result = resolveProjectConfig(input);
      }, path).not.toThrow();
      expectTypedFailure(result!, "invalid-selection", path);
    }
  });

  test("validates the desired envelope instead of silently ignoring it", () => {
    const cases: ReadonlyArray<{ readonly override: object; readonly path: string }> = [
      { override: { $schema: "https://example.invalid/other.json" }, path: "/$schema" },
      { override: { schemaVersion: 1 }, path: "/schemaVersion" },
      { override: { capabilities: { bogus: true } }, path: "/capabilities/bogus" },
    ];
    for (const { override, path } of cases) {
      const input = { ...desired(), ...override } as unknown as DesiredProjectConfig;
      expectTypedFailure(resolveProjectConfig(input), "invalid-selection", path);
    }
  });

  test("rejects a project runtime that masks a different backend runtime", () => {
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          runtime: "node",
          backend: { hostApp: "web", executionRuntime: "bun", database: "postgres" },
        }),
      ),
      "conflicting-execution-runtime",
      "/runtime",
    );
    // The masked backend runtime is still validated as a closed union.
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          runtime: "bun",
          backend: { hostApp: "web", executionRuntime: "deno" as never, database: "postgres" },
        }),
      ),
      "unsupported-execution-runtime",
      "/backend/executionRuntime",
    );
  });

  test("rejects unknown app targets, deploy targets, and database providers", () => {
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          apps: [{ id: "web", target: "svelte" as never, deploy: "none" }],
        }),
      ),
      "invalid-selection",
      "/apps/web/target",
    );
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          apps: [{ id: "web", target: "nextjs", deploy: "aws" as never }],
        }),
      ),
      "invalid-selection",
      "/apps/web/deploy",
    );
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          backend: { hostApp: "web", executionRuntime: "bun", database: "mysql" as never },
        }),
      ),
      "invalid-selection",
      "/backend/database",
    );
  });

  test("applies the portable-name policy to app ids that become path segments", () => {
    for (const id of ["con", "NUL", `${"a".repeat(101)}`]) {
      const result = resolveProjectConfig(
        desired({ apps: [{ id, target: "nextjs", deploy: "none" }] }),
      );
      expectTypedFailure(result, "invalid-app-id", "/apps");
    }
  });

  test("evaluates capability deploy policy for every server-capable app", () => {
    const result = resolveProjectConfig(
      desired({
        mode: "monorepo",
        apps: [
          { id: "web", target: "nextjs", deploy: "fly" },
          { id: "console", target: "tanstack-start", deploy: "vercel" },
        ],
        backend: { hostApp: "web", executionRuntime: "bun", database: "postgres" },
        capabilities: { messaging: true },
      }),
    );

    expect(result.ok).toBe(false);
    const deployPaths = result.issues
      .filter((issue) => issue.code === "capability-deploy-binding-unsupported")
      .map((issue) => issue.path);
    expect(deployPaths).toContain("/apps/console/deploy");
    expect(deployPaths).not.toContain("/apps/web/deploy");
  });

  test("reports an unsupported package manager", () => {
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          packageManager: { name: "npm" as never, version: "10.0.0" as never },
        }),
      ),
      "unsupported-package-manager",
      "/packageManager",
    );
  });

  test("requires at least one application", () => {
    expectTypedFailure(
      resolveProjectConfig(desired({ apps: [], backend: false })),
      "app-required",
      "/apps",
    );
  });

  test("rejects missing and non-server backend host apps", () => {
    expectTypedFailure(
      resolveProjectConfig(
        desired({ backend: { hostApp: "console", executionRuntime: "bun", database: "postgres" } }),
      ),
      "backend-host-app-missing",
      "/backend/hostApp",
    );
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          mode: "monorepo",
          apps: [
            { id: "web", target: "nextjs", deploy: "none" },
            { id: "mobile", target: "expo", deploy: "none" },
          ],
          backend: { hostApp: "mobile", executionRuntime: "bun", database: "postgres" },
        }),
      ),
      "backend-host-target-unsupported",
      "/backend/hostApp",
    );
  });

  test("rejects an unsupported execution runtime", () => {
    expectTypedFailure(
      resolveProjectConfig(
        desired({
          backend: { hostApp: "web", executionRuntime: "deno" as never, database: "postgres" },
        }),
      ),
      "unsupported-execution-runtime",
      "/backend/executionRuntime",
    );
  });

  test("rejects duplicate billing providers to match the packaged uniqueItems schema", () => {
    const result = resolveProjectConfig(
      desired({ capabilities: { billing: { providers: ["stripe", "stripe"] } } }),
    );
    expectTypedFailure(result, "duplicate-selection", "/capabilities/billing/providers");
  });

  test("rejects malformed dependency-security resolutions with a typed issue", () => {
    const result = resolveProjectConfig(
      desired({ dependencySecurity: { schemaVersion: 2, resolutions: [] } }),
    );
    expectTypedFailure(result, "invalid-dependency-security", "/dependencySecurity");
  });

  test("returns a typed failure for null and undefined configurations", () => {
    for (const value of [null, undefined]) {
      const result = resolveProjectConfig(value as never);
      expect(result.ok).toBe(false);
      expect(result.issues[0]?.code).toBe("invalid-selection");
      expect(result.issues[0]?.path).toBe("/");
    }
  });

  test("rejects padded identities and unknown nested keys the persisted schema rejects", () => {
    const cases: readonly object[] = [
      { ...desired(), name: " demo " },
      { ...desired(), apps: [{ id: " web ", target: "nextjs", deploy: "none" }] },
      {
        ...desired(),
        backend: { hostApp: " web ", executionRuntime: "bun", database: "postgres" },
      },
      {
        ...desired(),
        packageManager: { name: "bun", version: runtime.bun, extra: true },
      },
      { ...desired(), apps: [{ id: "web", target: "nextjs", deploy: "none", extra: true }] },
      {
        ...desired(),
        backend: { hostApp: "web", executionRuntime: "bun", database: "postgres", extra: true },
      },
      { ...desired(), capabilities: { featureFlags: { provider: "posthog", extra: true } } },
      { ...desired(), capabilities: { jobs: { userFacingApi: true, extra: true } } },
    ];
    for (const input of cases) {
      const result = resolveProjectConfig(input as DesiredProjectConfig);
      expect(result.ok, JSON.stringify(input)).toBe(false);
      expect(
        result.issues.some(
          (issue) =>
            issue.code === "invalid-selection" &&
            (issue.message.includes("whitespace") || issue.message.includes("Unknown")),
        ),
        JSON.stringify(result.issues),
      ).toBe(true);
    }
  });
});

describe("domain canonicalization invariants", () => {
  test("deepFreeze walks descendants even when the input is already frozen", () => {
    const nested = { value: 1 };
    const child = Object.freeze({ nested });
    const parent = Object.freeze({ child });
    deepFreeze(parent);
    expect(Object.isFrozen(child)).toBe(true);
    expect(Object.isFrozen(nested)).toBe(true);
  });

  test("deepFreeze terminates on cyclic structures", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    deepFreeze(cyclic);
    expect(Object.isFrozen(cyclic)).toBe(true);
    expect(Object.isFrozen(cyclic.self)).toBe(true);
  });

  test("domain and lib selection axes stay identical", () => {
    expect(DOMAIN_CACHE_PROVIDERS).toEqual(availableCacheProviders);
    expect(DOMAIN_DATABASE_PROVIDERS).toEqual(availableDatabases);
    expect(DOMAIN_DEPLOY_TARGETS).toEqual(availableDeployTargets);
    expect(DOMAIN_PROJECT_MODES).toEqual(availableModes);
  });
});
