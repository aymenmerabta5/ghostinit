import {
  getCapabilityDefinition,
  getEffectiveCapabilityClientBinding,
} from "../capabilities/support-catalog.js";
import { CAPABILITY_OPERATION_EVIDENCE } from "../capabilities/operation-evidence.js";
import type { CapabilityId, CapabilityOperationEvidence } from "../capabilities/types.js";
import { canonicalHash, sha256 } from "../project/canonical.js";
import type { ResolvedProjectConfig } from "../project/config.js";
import { GenerationPlanError } from "./plan-validation.js";
import type { GenerationPlan, PlannedFile } from "./types.js";

function requiresClientSurface(config: ResolvedProjectConfig, capability: CapabilityId): boolean {
  const definition = getCapabilityDefinition(capability);
  if (!definition.clientSurfaceRequired) return false;
  return capability !== "jobs" || config.capabilities.jobs.userFacingApi;
}

function appFiles(
  plan: GenerationPlan,
  appId: string,
  target: ResolvedProjectConfig["apps"][number]["target"],
): PlannedFile[] {
  return plan.files.filter(
    (file) => file.provenance.appId === appId && file.provenance.target === target,
  );
}

/**
 * Release evidence is independent from renderer provenance. A generated route
 * may bind an operation ID, but only an executable, source-controlled test can
 * satisfy the behavioral proof obligation.
 */
export function assertCapabilityOperationEvidence(
  config: ResolvedProjectConfig,
  evidence: readonly CapabilityOperationEvidence[] = CAPABILITY_OPERATION_EVIDENCE,
): void {
  const byOperationId = new Map(evidence.map((entry) => [entry.operationId, entry]));
  for (const capability of config.enabledCapabilities) {
    const definition = getCapabilityDefinition(capability);
    const missingOperations = definition.acceptanceOperationIds.filter((operationId) => {
      const entry = byOperationId.get(operationId);
      return (
        entry?.capability !== capability ||
        !entry.artifacts.some(
          (artifact) =>
            artifact.kind === "bun-test" &&
            /^tests\/(?:unit|integration)\/.+\.test\.[cm]?[jt]sx?$/.test(artifact.path) &&
            artifact.testName.trim().length > 0,
        )
      );
    });
    if (missingOperations.length === 0) continue;
    throw new GenerationPlanError(
      "missing-capability-operation-evidence",
      `Capability ${capability} has advertised operations without behavioral evidence`,
      { capability, missingOperations: missingOperations.join(",") },
    );
  }
}

/**
 * Fail closed when a plan is not bound to the configuration it claims to
 * describe. Stored hashes are recomputed, not just compared: a hand-assembled
 * config, plan, or file body must not pass because its digest merely looks
 * well formed.
 */
export function assertPlanMatchesConfig(config: ResolvedProjectConfig, plan: GenerationPlan): void {
  const { configHash, ...configBody } = config;
  const expectedConfigHash = canonicalHash(configBody);
  if (expectedConfigHash !== configHash) {
    throw new GenerationPlanError(
      "invalid-project-config-hash",
      "ResolvedProjectConfig hash does not match its contents",
      { expected: expectedConfigHash, actual: configHash },
    );
  }
  const { planHash, ...planBody } = plan;
  const expectedPlanHash = canonicalHash(planBody);
  if (expectedPlanHash !== planHash) {
    throw new GenerationPlanError(
      "invalid-plan-hash",
      "GenerationPlan hash does not match its contents",
      { expected: expectedPlanHash, actual: planHash },
    );
  }
  for (const file of plan.files) {
    const expectedContentHash = sha256(file.content);
    if (expectedContentHash !== file.contentHash) {
      throw new GenerationPlanError(
        "invalid-file-content-hash",
        `Planned file ${file.physicalPath} content hash does not match its content`,
        {
          physicalPath: file.physicalPath,
          expected: expectedContentHash,
          actual: file.contentHash,
        },
      );
    }
  }
  if (plan.projectConfigHash !== config.configHash) {
    throw new GenerationPlanError(
      "invalid-project-config-hash",
      "GenerationPlan was built for a different project configuration",
      {
        expected: config.configHash,
        actual: plan.projectConfigHash,
      },
    );
  }
  const apps = new Map(config.apps.map((app) => [app.id, app]));
  const enabled = new Set(config.enabledCapabilities);
  for (const file of plan.files) {
    const { provenance } = file;
    // The hash binds the file set to the config, but a hand-assembled or stale
    // provenance can still name a capability or app the config never selected.
    if (provenance.capability !== null && !enabled.has(provenance.capability)) {
      throw new GenerationPlanError(
        "invalid-provenance",
        `Planned file ${file.physicalPath} claims disabled capability ${provenance.capability}`,
        { physicalPath: file.physicalPath, capability: provenance.capability },
      );
    }
    if (provenance.appId === null) continue;
    const app = apps.get(provenance.appId);
    if (!app) {
      throw new GenerationPlanError(
        "invalid-provenance",
        `Planned file ${file.physicalPath} names unselected application ${provenance.appId}`,
        { physicalPath: file.physicalPath, appId: provenance.appId },
      );
    }
    if (provenance.target !== app.target) {
      throw new GenerationPlanError(
        "invalid-provenance",
        `Planned file ${file.physicalPath} names ${provenance.target}, but ${app.id} is ${app.target}`,
        { physicalPath: file.physicalPath, appId: app.id, target: String(provenance.target) },
      );
    }
  }
}

/** Fail closed when a declared supported client binding has incomplete render evidence. */
export function assertClientSurfaceCoverage(
  config: ResolvedProjectConfig,
  plan: GenerationPlan,
  operationEvidence: readonly CapabilityOperationEvidence[] = CAPABILITY_OPERATION_EVIDENCE,
): void {
  assertPlanMatchesConfig(config, plan);
  assertCapabilityOperationEvidence(config, operationEvidence);
  for (const capability of config.enabledCapabilities) {
    if (!requiresClientSurface(config, capability)) continue;
    for (const app of config.apps) {
      const binding = getEffectiveCapabilityClientBinding({
        capability,
        target: app.target,
        database: config.backend === false ? "none" : config.backend.database,
        billingProviders: config.capabilities.billing.providers,
      });
      if (binding.status !== "supported") {
        throw new GenerationPlanError(
          "missing-client-surface-artifact",
          `Resolved capability ${capability} has no supported ${app.target} binding`,
          { capability, appId: app.id, target: app.target },
        );
      }

      const scoped = appFiles(plan, app.id, app.target);
      const capabilityFiles = scoped.filter((file) => file.provenance.capability === capability);
      // A capability-bearing file may carry routes, adapters, and acceptance
      // labels, but the app manifest artifact must come from a real app-level
      // manifest file (capability-free), not from a capability contribution.
      const artifacts = new Set([
        ...capabilityFiles
          .flatMap((file) => file.provenance.artifacts)
          .filter((artifact) => artifact !== "manifest"),
        ...scoped
          .filter(
            (file) =>
              file.provenance.capability === null && file.provenance.artifacts.includes("manifest"),
          )
          .flatMap((file) => file.provenance.artifacts),
      ]);
      const missingArtifacts = binding.requiredArtifacts.filter(
        (artifact) => !artifacts.has(artifact),
      );
      const acceptance = new Set(capabilityFiles.flatMap((file) => file.provenance.acceptance));
      const missingOperations = binding.requiredOperationIds.filter(
        (operation) => !acceptance.has(operation),
      );
      if (missingArtifacts.length === 0 && missingOperations.length === 0) continue;

      throw new GenerationPlanError(
        "missing-client-surface-artifact",
        `GenerationPlan is missing declared ${capability} client-surface evidence for ${app.id}`,
        {
          capability,
          appId: app.id,
          target: app.target,
          missingArtifacts: missingArtifacts.join(","),
          missingOperations: missingOperations.join(","),
        },
      );
    }
  }
}
