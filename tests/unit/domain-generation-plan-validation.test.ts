import { describe, expect, test } from "bun:test";
import { runtime } from "../../packages/versions/src/index.js";
import {
  assertCapabilityOperationEvidence,
  assertClientSurfaceCoverage,
  assertPlanMatchesConfig,
  buildGenerationPlan,
  GenerationPlanError,
  type GenerationPlanErrorCode,
  type PlannedFileInput,
  type PlannedSecretOperation,
} from "../../src/domain/generation/index.js";
import {
  canonicalHash,
  PROJECT_CONFIG_SCHEMA_URI,
  resolveProjectConfig,
  sha256,
  type ResolvedProjectConfig,
} from "../../src/domain/project/index.js";
import type { DesiredCapabilities } from "../../src/domain/capabilities/index.js";

const configHash = sha256("resolved-config");

function plannedFile(overrides: Partial<PlannedFileInput> = {}): PlannedFileInput {
  return {
    logicalPath: "application/a.ts",
    physicalPath: "src/a.ts",
    content: "export const a = 1;\n",
    owner: "application",
    lifecycle: "generator-owned",
    provenance: {
      renderer: "baseline.next",
      source: "src/generation/baseline",
      capability: null,
      acceptance: ["project.render.v2"],
      contribution: ["baseline.core"],
    },
    ...overrides,
  };
}

function secret(overrides: Partial<PlannedSecretOperation> = {}): PlannedSecretOperation {
  return {
    kind: "require-external",
    reference: "stripe.api-key",
    environmentKey: "STRIPE_SECRET_KEY",
    provider: "stripe",
    placeholder: "REPLACE_WITH_STRIPE_SECRET_KEY",
    destinations: [{ physicalPath: ".env.local", format: "dotenv", field: "STRIPE_SECRET_KEY" }],
    ...overrides,
  } as unknown as PlannedSecretOperation;
}

function expectPlanError(
  run: () => unknown,
  code: GenerationPlanErrorCode,
  details?: Record<string, string>,
): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(GenerationPlanError);
    const planError = error as GenerationPlanError;
    expect(planError.code).toBe(code);
    if (details !== undefined) expect(planError.details).toMatchObject(details);
    return;
  }
  throw new Error(`Expected GenerationPlanError ${code}`);
}

function resolved(capabilities: DesiredCapabilities = {}): ResolvedProjectConfig {
  const result = resolveProjectConfig({
    $schema: PROJECT_CONFIG_SCHEMA_URI,
    schemaVersion: 2,
    name: "plan-config",
    mode: "single",
    packageManager: { name: "bun", version: runtime.bun },
    apps: [{ id: "mobile", target: "expo", deploy: "none" }],
    backend: false,
    capabilities,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.config;
}

describe("V2 generation plan structural validation", () => {
  test("rejects a malformed project config hash", () => {
    expectPlanError(
      () => buildGenerationPlan({ projectConfigHash: "not-a-hash", files: [] }),
      "invalid-project-config-hash",
    );
  });

  test("rejects every non-canonical plan path shape", () => {
    for (const physicalPath of [
      "../escape.ts",
      "/absolute.ts",
      "C:/drive.ts",
      "src//double.ts",
      "src\\windows.ts",
      "src/./current.ts",
      "src/C:/embedded.ts",
      "src/CON.ts",
      "src/nul.log",
      "src/trailing /file.ts",
      "src/trailing./file.ts",
      "src/file?.ts",
      "src/file<.ts",
      "src/file>.ts",
      "src/file|.ts",
      "src/file*.ts",
      "src/control\u0001.ts",
    ]) {
      expectPlanError(
        () =>
          buildGenerationPlan({
            projectConfigHash: configHash,
            files: [plannedFile({ physicalPath })],
          }),
        "invalid-plan-path",
        { physicalPath },
      );
    }
    // Bracketed router segments and dotfiles remain valid portable paths.
    expect(() =>
      buildGenerationPlan({
        projectConfigHash: configHash,
        files: [
          plannedFile({
            logicalPath: "app/api/[...path]/route.ts",
            physicalPath: "app/api/[...path]/route.ts",
          }),
          plannedFile({ logicalPath: ".env.local", physicalPath: ".env.local" }),
        ],
      }),
    ).not.toThrow();
  });

  test("rejects unknown file owners and lifecycles", () => {
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [plannedFile({ owner: "nope" as never })],
        }),
      "invalid-file-owner",
    );
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [plannedFile({ lifecycle: "nope" as never })],
        }),
      "invalid-file-lifecycle",
    );
  });

  test("rejects inconsistent and unadvertised provenance", () => {
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [
            plannedFile({
              provenance: {
                renderer: "tests.provenance",
                source: "tests/provenance",
                capability: null,
                appId: "web",
                acceptance: [],
                contribution: [],
              },
            }),
          ],
        }),
      "invalid-provenance",
    );

    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [
            plannedFile({
              provenance: {
                renderer: "tests.provenance",
                source: "tests/provenance",
                capability: "analytics",
                artifacts: ["route"],
                acceptance: [],
                contribution: [],
              },
            }),
          ],
        }),
      "invalid-provenance",
    );

    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [
            plannedFile({
              provenance: {
                renderer: "tests.provenance",
                source: "tests/provenance",
                capability: "analytics",
                acceptance: ["billing.checkout.v1"],
                contribution: [],
              },
            }),
          ],
        }),
      "invalid-provenance",
      { capability: "analytics", operation: "billing.checkout.v1" },
    );

    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [
            plannedFile({
              provenance: {
                renderer: "tests.provenance",
                source: "tests/provenance",
                capability: null,
                appId: "con",
                target: "nextjs",
                acceptance: [],
                contribution: [],
              },
            }),
          ],
        }),
      "invalid-provenance",
    );
  });

  test("rejects unsupported secret destination formats and fields", () => {
    for (const destination of [
      { physicalPath: ".env.local", format: "yaml" as never, field: "STRIPE_SECRET_KEY" },
      { physicalPath: ".env.local", format: "dotenv" as const, field: "lower_case" },
    ]) {
      expectPlanError(
        () =>
          buildGenerationPlan({
            projectConfigHash: configHash,
            files: [],
            secrets: [secret({ destinations: [destination] })],
          }),
        "invalid-secret-operation",
      );
    }
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [],
          secrets: [secret({ placeholder: "not-a-placeholder" as never })],
        }),
      "invalid-secret-operation",
    );
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [],
          secrets: [
            {
              kind: "generate-self-issued",
              reference: "auth.session-secret",
              environmentKey: "BETTER_AUTH_SECRET",
              bytes: 8,
              encoding: "hex",
              destinations: [
                { physicalPath: ".env.local", format: "dotenv", field: "BETTER_AUTH_SECRET" },
              ],
            },
          ],
        }),
      "invalid-secret-operation",
    );
  });

  test("rejects duplicate secret references and destinations", () => {
    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [],
          secrets: [
            secret(),
            secret({
              environmentKey: "STRIPE_WEBHOOK_SECRET",
              destinations: [
                {
                  physicalPath: ".env.local",
                  format: "dotenv",
                  field: "STRIPE_WEBHOOK_SECRET",
                },
              ],
            }),
          ],
        }),
      "duplicate-secret-reference",
    );

    expectPlanError(
      () =>
        buildGenerationPlan({
          projectConfigHash: configHash,
          files: [],
          secrets: [
            secret(),
            secret({ reference: "stripe.second-key", environmentKey: "STRIPE_SECRET_KEY" }),
          ],
        }),
      "duplicate-secret-destination",
    );
  });

  test("binds a plan to the resolved config it claims to describe", () => {
    const config = resolved();
    const plan = buildGenerationPlan({
      projectConfigHash: sha256("a-different-config"),
      files: [],
    });
    expectPlanError(
      () => assertClientSurfaceCoverage(config, plan),
      "invalid-project-config-hash",
      { expected: config.configHash, actual: plan.projectConfigHash },
    );
  });

  test("recomputes stored config, plan, and file hashes instead of trusting their shape", () => {
    const config = resolved();
    const validPlan = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [plannedFile()],
    });
    expect(() => assertPlanMatchesConfig(config, validPlan)).not.toThrow();

    expectPlanError(
      () => assertPlanMatchesConfig({ ...config, configHash: sha256("tampered") }, validPlan),
      "invalid-project-config-hash",
    );

    expectPlanError(
      () => assertPlanMatchesConfig(config, { ...validPlan, planHash: sha256("tampered") }),
      "invalid-plan-hash",
    );

    // Isolate the content hash: re-sign the plan body so only the file digest is wrong.
    const tamperedFile = { ...validPlan.files[0]!, contentHash: sha256("other") };
    const files = [tamperedFile];
    const body = {
      $schema: validPlan.$schema,
      schemaVersion: 1 as const,
      projectConfigHash: validPlan.projectConfigHash,
      files,
      secrets: validPlan.secrets,
    };
    expectPlanError(
      () => assertPlanMatchesConfig(config, { ...validPlan, files, planHash: canonicalHash(body) }),
      "invalid-file-content-hash",
      { physicalPath: tamperedFile.physicalPath },
    );
  });

  test("rejects provenance that names disabled capabilities or unselected apps", () => {
    const config = resolved({ analytics: true });

    const disabledCapability = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [
        plannedFile({
          provenance: {
            renderer: "tests.provenance",
            source: "tests/provenance",
            capability: "billing",
            appId: "mobile",
            target: "expo",
            acceptance: [],
            contribution: [],
          },
        }),
      ],
    });
    expectPlanError(
      () => assertPlanMatchesConfig(config, disabledCapability),
      "invalid-provenance",
      { capability: "billing" },
    );

    const unselectedApp = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [
        plannedFile({
          provenance: {
            renderer: "tests.provenance",
            source: "tests/provenance",
            capability: null,
            appId: "web",
            target: "nextjs",
            acceptance: [],
            contribution: [],
          },
        }),
      ],
    });
    expectPlanError(() => assertPlanMatchesConfig(config, unselectedApp), "invalid-provenance", {
      appId: "web",
    });

    const wrongTarget = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [
        plannedFile({
          provenance: {
            renderer: "tests.provenance",
            source: "tests/provenance",
            capability: null,
            appId: "mobile",
            target: "nextjs",
            acceptance: [],
            contribution: [],
          },
        }),
      ],
    });
    expectPlanError(() => assertPlanMatchesConfig(config, wrongTarget), "invalid-provenance", {
      appId: "mobile",
    });
  });

  test("requires a real app manifest instead of a capability-bearing file", () => {
    const config = resolved({ analytics: true });
    const capabilityFile = plannedFile({
      logicalPath: "analytics/route.tsx",
      physicalPath: "apps/mobile/src/analytics.tsx",
      provenance: {
        renderer: "tests.analytics",
        source: "tests/analytics",
        capability: "analytics",
        appId: "mobile",
        target: "expo",
        artifacts: ["route", "adapter", "acceptance", "manifest"],
        acceptance: ["analytics.capture.v1"],
        contribution: ["tests.analytics"],
      },
    });

    const withoutManifest = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [capabilityFile],
    });
    expectPlanError(
      () => assertClientSurfaceCoverage(config, withoutManifest),
      "missing-client-surface-artifact",
      { capability: "analytics", appId: "mobile", missingArtifacts: "manifest" },
    );

    const withManifest = buildGenerationPlan({
      projectConfigHash: config.configHash,
      files: [
        capabilityFile,
        plannedFile({
          logicalPath: "app/manifest",
          physicalPath: "apps/mobile/package.json",
          content: "{}\n",
          owner: "root",
          provenance: {
            renderer: "tests.manifest",
            source: "tests/manifest",
            capability: null,
            appId: "mobile",
            target: "expo",
            artifacts: ["manifest"],
            acceptance: [],
            contribution: ["tests.manifest"],
          },
        }),
      ],
    });
    expect(() => assertClientSurfaceCoverage(config, withManifest)).not.toThrow();
  });

  test("requires behavioral evidence for every advertised capability operation", () => {
    const config = resolved({ analytics: true });
    expectPlanError(
      () => assertCapabilityOperationEvidence(config, []),
      "missing-capability-operation-evidence",
      { capability: "analytics" },
    );
  });
});
