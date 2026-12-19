import {
  isCapabilityDeployBindingSupported,
  isDatabaseDeployBindingSupported,
  isDeployBindingSupported,
} from "../capabilities/support-catalog.js";
import { CAPABILITY_IDS, type DesiredCapabilities } from "../capabilities/types.js";
import {
  applyCapabilityClosure,
  createCapabilityState,
  resolveCapabilities,
  validateCapabilityRequirements,
} from "./capability-resolution.js";
import { canonicalHash, deepFreeze } from "./canonical.js";
import { billingSelectionError } from "./billing-selection.js";
import { normalizeDependencySecurityResolutions } from "../dependency-security/resolutions.js";
import type { DependencySecurityResolutions } from "../dependency-security/types.js";
import {
  EXECUTION_RUNTIMES,
  isPortableName,
  PACKAGE_MANAGERS,
  PORTABLE_NAME_MAX_UTF8_BYTES,
  SERVER_APP_TARGETS,
  type BillingProvider,
} from "./choices.js";
import { validateDesiredSelections } from "./selection-validation.js";
import {
  RESOLVED_PROJECT_CONFIG_SCHEMA_URI,
  type DesiredProjectApp,
  type DesiredProjectConfig,
  type ResolvedProjectApp,
  type ResolvedProjectConfig,
} from "./config.js";
import {
  addResolutionIssue,
  sortedResolutionIssues,
  type ResolutionIssueMap,
  type ResolutionResult,
} from "./resolution-issues.js";

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function appSort(left: ResolvedProjectApp, right: ResolvedProjectApp): number {
  return (
    compareText(left.id, right.id) ||
    compareText(left.target, right.target) ||
    compareText(left.deploy, right.deploy)
  );
}

function uniqueSorted<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)].sort(compareText);
}

function normalizeApp(app: DesiredProjectApp): ResolvedProjectApp {
  return { id: app.id.trim(), target: app.target, deploy: app.deploy };
}

function validateProjectIdentity(
  desired: DesiredProjectConfig,
  issues: ResolutionIssueMap,
): string {
  const name = desired.name.trim();
  if (!isPortableName(name)) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "invalid-project-name",
      path: "/name",
      capability: null,
      message: `Project names must begin with a lowercase letter, contain only lowercase letters, digits, or single hyphens, end with a letter or digit, avoid Windows device names, and be at most ${PORTABLE_NAME_MAX_UTF8_BYTES} UTF-8 bytes.`,
      suggestion: "Use the same project-name grammar accepted by create and init.",
    });
  }

  const supportedPackageManager = PACKAGE_MANAGERS.some(
    (entry) =>
      entry.name === desired.packageManager.name &&
      entry.version === desired.packageManager.version,
  );
  if (!supportedPackageManager) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "unsupported-package-manager",
      path: "/packageManager",
      capability: null,
      message: `${desired.packageManager.name}@${desired.packageManager.version} is not in the support catalog.`,
      suggestion: `Use ${PACKAGE_MANAGERS[0].name}@${PACKAGE_MANAGERS[0].version}.`,
    });
  }
  return name;
}

function normalizeAndValidateApps(
  desired: DesiredProjectConfig,
  issues: ResolutionIssueMap,
): ResolvedProjectApp[] {
  const apps = desired.apps.map(normalizeApp).sort(appSort);
  if (apps.length === 0) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "app-required",
      path: "/apps",
      capability: null,
      message: "At least one application target is required.",
      suggestion: "Add a web, mobile, or desktop application.",
    });
  }

  const seenAppIds = new Set<string>();
  for (const app of apps) {
    if (!isPortableName(app.id)) {
      addResolutionIssue(issues, {
        severity: "error",
        code: "invalid-app-id",
        path: "/apps",
        capability: null,
        message: `Application id ${JSON.stringify(app.id)} is invalid.`,
        suggestion: `Use a portable lowercase identifier (Windows device names and ids longer than ${PORTABLE_NAME_MAX_UTF8_BYTES} UTF-8 bytes are rejected).`,
      });
    }
    if (seenAppIds.has(app.id)) {
      addResolutionIssue(issues, {
        severity: "error",
        code: "duplicate-app-id",
        path: "/apps",
        capability: null,
        message: `Application id ${JSON.stringify(app.id)} is declared more than once.`,
        suggestion: "Give every application a unique id.",
      });
    }
    seenAppIds.add(app.id);
  }

  if (desired.mode === "single" && apps.length !== 1) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "single-mode-app-count",
      path: "/apps",
      capability: null,
      message: `Single mode requires exactly one application; received ${apps.length}.`,
      suggestion: "Select monorepo mode or keep one application.",
    });
  }
  return apps;
}

function validateBindings(
  desired: DesiredProjectConfig,
  apps: readonly ResolvedProjectApp[],
  issues: ResolutionIssueMap,
): void {
  const declaredRuntime = desired.runtime;
  const backendRuntime = desired.backend === false ? undefined : desired.backend.executionRuntime;
  if (backendRuntime !== undefined && !EXECUTION_RUNTIMES.includes(backendRuntime)) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "unsupported-execution-runtime",
      path: "/backend/executionRuntime",
      capability: null,
      message: `${backendRuntime} is not a supported execution runtime.`,
      suggestion: `Select one of: ${EXECUTION_RUNTIMES.join(", ")}.`,
    });
  }
  if (
    declaredRuntime !== undefined &&
    backendRuntime !== undefined &&
    declaredRuntime !== backendRuntime
  ) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "conflicting-execution-runtime",
      path: "/runtime",
      capability: null,
      message: `Project runtime ${declaredRuntime} conflicts with backend runtime ${backendRuntime}.`,
      suggestion: "Keep one runtime, or align project.runtime with backend.executionRuntime.",
    });
  }
  const executionRuntime =
    declaredRuntime ??
    (desired.backend === false ? EXECUTION_RUNTIMES[0] : desired.backend.executionRuntime);
  if (!EXECUTION_RUNTIMES.includes(executionRuntime)) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "unsupported-execution-runtime",
      path: declaredRuntime === undefined ? "/backend/executionRuntime" : "/runtime",
      capability: null,
      message: `${executionRuntime} is not a supported execution runtime.`,
      suggestion: `Select one of: ${EXECUTION_RUNTIMES.join(", ")}.`,
    });
  }

  for (const app of apps) {
    if (
      !isDeployBindingSupported({
        target: app.target,
        mode: desired.mode,
        executionRuntime,
        deployTarget: app.deploy,
      })
    ) {
      addResolutionIssue(issues, {
        severity: "error",
        code: "unsupported-deploy-binding",
        path: `/apps/${app.id}/deploy`,
        capability: null,
        message: `${app.deploy} is not supported for ${desired.mode}/${app.target}/${executionRuntime}.`,
        suggestion: "Select a deploy binding listed in the support catalog.",
      });
    }
  }

  if (desired.backend === false) return;
  const hostAppId = desired.backend.hostApp.trim();
  const hostApp = apps.find((app) => app.id === hostAppId);
  if (!hostApp) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "backend-host-app-missing",
      path: "/backend/hostApp",
      capability: null,
      message: `Backend host ${JSON.stringify(hostAppId)} does not name a selected application.`,
      suggestion: "Select an existing server-capable application id.",
    });
  } else if (hostApp.target !== "nextjs" && hostApp.target !== "tanstack-start") {
    addResolutionIssue(issues, {
      severity: "error",
      code: "backend-host-target-unsupported",
      path: "/backend/hostApp",
      capability: null,
      message: `${hostApp.target} cannot host the selected backend.`,
      suggestion: "Use a nextjs or tanstack-start application as the backend host.",
    });
  } else if (
    !isDatabaseDeployBindingSupported({
      database: desired.backend.database,
      deployTarget: hostApp.deploy,
    })
  ) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "database-deploy-binding-unsupported",
      path: `/apps/${hostApp.id}/deploy`,
      capability: null,
      message:
        desired.backend.database === "postgres" && hostApp.deploy === "cloudflare"
          ? "Cloudflare Workers does not support the generated PostgreSQL adapter; a request-scoped Hyperdrive adapter is required."
          : `${desired.backend.database} is not supported on ${hostApp.deploy}.`,
      suggestion:
        hostApp.deploy === "cloudflare"
          ? "Select Convex or database=none, or choose Fly/Docker until a Workers-native database adapter is generated."
          : "Select a database/deployment binding listed in the support catalog.",
    });
  }
}

function normalizeBilling(
  capabilities: DesiredCapabilities,
  issues: ResolutionIssueMap,
): BillingProvider[] {
  const providers =
    capabilities.billing === false || capabilities.billing === undefined
      ? []
      : capabilities.billing.providers;
  const normalized = uniqueSorted(providers);
  const selectionError = billingSelectionError(normalized);
  if (selectionError !== undefined) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "billing-provider-conflict",
      path: "/capabilities/billing/providers",
      capability: "billing",
      message: selectionError,
      suggestion:
        "Choose one of Stripe, Paddle, or Polar, with optional Chargily and manual payments.",
    });
  }
  if (
    capabilities.billing !== false &&
    capabilities.billing !== undefined &&
    normalized.length === 0
  ) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "billing-provider-required",
      path: "/capabilities/billing/providers",
      capability: "billing",
      message: "Billing is enabled without a provider.",
      suggestion: "Select at least one supported billing provider or disable billing.",
    });
  }
  if (normalized.length !== providers.length) {
    addResolutionIssue(issues, {
      severity: "error",
      code: "duplicate-selection",
      path: "/capabilities/billing/providers",
      capability: "billing",
      message: "Duplicate billing providers are not valid desired state.",
      suggestion:
        "Keep each billing provider only once; the packaged schema requires unique items.",
    });
  }
  return normalized;
}

export function resolveProjectConfig(desired: DesiredProjectConfig): ResolutionResult {
  const issueMap: ResolutionIssueMap = new Map();
  if (desired === null || typeof desired !== "object") {
    addResolutionIssue(issueMap, {
      severity: "error",
      code: "invalid-selection",
      path: "/",
      capability: null,
      message: `Project configuration must be an object; received ${desired === null ? "null" : typeof desired}.`,
      suggestion: "Provide a schemaVersion 2 desired project configuration.",
    });
    return deepFreeze({ ok: false, issues: sortedResolutionIssues(issueMap) });
  }
  let dependencySecurity: DependencySecurityResolutions | undefined;
  if (desired.dependencySecurity !== undefined) {
    try {
      dependencySecurity = normalizeDependencySecurityResolutions(desired.dependencySecurity);
    } catch (error) {
      addResolutionIssue(issueMap, {
        severity: "error",
        code: "invalid-dependency-security",
        path: "/dependencySecurity",
        capability: null,
        message: error instanceof Error ? error.message : String(error),
        suggestion:
          "Use verified compatible resolutions produced by dependency security maintenance.",
      });
    }
  }
  if (validateDesiredSelections(desired, issueMap)) {
    return deepFreeze({ ok: false, issues: sortedResolutionIssues(issueMap) });
  }
  const name = validateProjectIdentity(desired, issueMap);
  const apps = normalizeAndValidateApps(desired, issueMap);
  validateBindings(desired, apps, issueMap);
  const billingProviders = normalizeBilling(desired.capabilities, issueMap);

  const { state, explicitlyDisabled } = createCapabilityState(desired.capabilities);
  applyCapabilityClosure({
    state,
    explicitlyDisabled,
    desired: desired.capabilities,
    issues: issueMap,
  });
  validateCapabilityRequirements({
    state,
    explicitlyDisabled,
    config: desired,
    apps,
    issues: issueMap,
  });
  const backend = desired.backend;
  if (backend === false) {
    for (const app of apps) {
      for (const capability of CAPABILITY_IDS) {
        if (
          !state[capability] ||
          isCapabilityDeployBindingSupported({
            capability,
            database: "none",
            deployTarget: app.deploy,
          })
        ) {
          continue;
        }
        addResolutionIssue(issueMap, {
          severity: "error",
          code: "capability-deploy-binding-unsupported",
          path: `/apps/${app.id}/deploy`,
          capability,
          message: `${capability} has not been reviewed for ${app.deploy} without a backend.`,
          suggestion: "Select a reviewed deployment binding or disable the capability.",
        });
      }
    }
  } else {
    for (const app of apps) {
      if (!(SERVER_APP_TARGETS as readonly string[]).includes(app.target)) continue;
      if (
        !isDatabaseDeployBindingSupported({
          database: backend.database,
          deployTarget: app.deploy,
        })
      ) {
        addResolutionIssue(issueMap, {
          severity: "error",
          code: "database-deploy-binding-unsupported",
          path: `/apps/${app.id}/deploy`,
          capability: null,
          message:
            backend.database === "postgres" && app.deploy === "cloudflare"
              ? "Cloudflare Workers does not support the generated PostgreSQL adapter; a request-scoped Hyperdrive adapter is required."
              : `${backend.database} is not supported on ${app.deploy}.`,
          suggestion:
            app.deploy === "cloudflare"
              ? "Select Convex or database=none, or choose Fly/Docker until a Workers-native database adapter is generated."
              : "Select a database/deployment binding listed in the support catalog.",
        });
        continue;
      }
      for (const capability of CAPABILITY_IDS) {
        if (
          !state[capability] ||
          isCapabilityDeployBindingSupported({
            capability,
            database: backend.database,
            deployTarget: app.deploy,
          })
        ) {
          continue;
        }
        const isMessaging = capability === "messaging";
        const isJobs = capability === "jobs";
        const isStorage = capability === "storage";
        const isPdf = capability === "pdf";
        addResolutionIssue(issueMap, {
          severity: "error",
          code: "capability-deploy-binding-unsupported",
          path: `/apps/${app.id}/deploy`,
          capability,
          message: isMessaging
            ? `Postgres messaging requires a persistent custom server and cannot run on ${app.deploy}.`
            : isJobs
              ? `Postgres jobs require persistent worker and scheduler processes and cannot run on ${app.deploy}.`
              : isStorage
                ? `Postgres storage requires durable shared object storage and a persistent cleanup worker and cannot use the generated local-disk adapter on ${app.deploy}.`
                : isPdf
                  ? `PDF admission is process-local and cannot enforce global concurrency or per-actor limits on ${app.deploy}.`
                  : capability === "agent" && app.deploy === "cloudflare"
                    ? "Agent requires a persistent Node.js sidecar and is not supported on Cloudflare Workers."
                    : `${capability} is not supported on ${app.deploy} with ${backend.database}.`,
          suggestion: isMessaging
            ? "Use Fly or Docker, select Convex native realtime, or disable messaging."
            : isJobs
              ? "Use Fly or Docker, select Convex scheduled functions, or disable jobs."
              : isStorage
                ? "Use Fly or Docker, select Convex storage, or disable storage until an explicit external object-storage binding is configured."
                : isPdf
                  ? "Use the generated single-replica Fly or Docker profile, keep local execution to one web process, or add a shared transactional PDF admission adapter before scaling."
                  : capability === "agent" && app.deploy === "cloudflare"
                    ? "Use Fly or Docker, or disable Agent until a Workers-native runtime adapter is available."
                    : "Select a deployment binding listed for this capability in the support catalog.",
        });
      }
    }
  }

  const issues = sortedResolutionIssues(issueMap);
  if (issues.some((issue) => issue.severity === "error")) {
    return deepFreeze({ ok: false, issues });
  }

  const capabilities = resolveCapabilities(desired.capabilities, state, billingProviders);
  const enabledCapabilities = CAPABILITY_IDS.filter((id) => state[id]).sort(compareText);
  const executionRuntime =
    desired.runtime ??
    (desired.backend === false ? EXECUTION_RUNTIMES[0] : desired.backend.executionRuntime);
  const body = {
    $schema: RESOLVED_PROJECT_CONFIG_SCHEMA_URI,
    schemaVersion: 2 as const,
    catalogVersion: 2 as const,
    name,
    mode: desired.mode,
    runtime: executionRuntime,
    packageManager: {
      name: desired.packageManager.name,
      version: desired.packageManager.version,
    },
    apps,
    backend:
      desired.backend === false
        ? false
        : {
            hostApp: desired.backend.hostApp.trim(),
            executionRuntime,
            database: desired.backend.database,
          },
    capabilities,
    enabledCapabilities,
    ...(dependencySecurity === undefined ? {} : { dependencySecurity }),
  } as const;
  const config = {
    ...body,
    configHash: canonicalHash(body),
  } satisfies ResolvedProjectConfig;

  return deepFreeze({ ok: true, config, issues });
}
