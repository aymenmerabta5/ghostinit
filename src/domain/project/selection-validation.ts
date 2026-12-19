import {
  APP_TARGETS,
  CACHE_PROVIDERS,
  DATABASE_PROVIDERS,
  DEPLOY_TARGETS,
  FEATURE_FLAG_PROVIDERS,
  PROJECT_MODES,
} from "./choices.js";
import { CAPABILITY_IDS } from "../capabilities/types.js";
import { PROJECT_CONFIG_SCHEMA_URI, type DesiredProjectConfig } from "./config.js";
import { addResolutionIssue, type ResolutionIssueMap } from "./resolution-issues.js";

const BOOLEAN_CAPABILITIES = [
  "transport",
  "auth",
  "messaging",
  "email",
  "storage",
  "analytics",
  "i18n",
  "pdf",
  "agent",
  "notifications",
] as const;

const PACKAGE_MANAGER_KEYS = ["name", "version"] as const;
const APP_KEYS = ["id", "target", "deploy"] as const;
const BACKEND_KEYS = ["hostApp", "executionRuntime", "database"] as const;
const FEATURE_FLAG_KEYS = ["provider"] as const;
const JOB_KEYS = ["userFacingApi"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The persisted-config schema is strict; resolution must not accept more. */
function unknownKeys(value: Record<string, unknown>, allowed: readonly string[]): string[] {
  return Object.keys(value).filter((key) => !allowed.includes(key));
}

function isClosedOption(values: readonly string[], value: unknown): value is string {
  return typeof value === "string" && values.includes(value);
}

function closedOptions(values: readonly string[]): string {
  return values.join(", ");
}

function describeValue(value: unknown): string {
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "symbol") return value.toString();
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Validate runtime shapes and closed unions before resolution reads them.
 * `DesiredProjectConfig` is a compile-time contract; persisted or programmatic
 * input can still violate it. Returns true when a structural error was added.
 */
export function validateDesiredSelections(
  desired: DesiredProjectConfig,
  issues: ResolutionIssueMap,
): boolean {
  let invalid = false;
  const reject = (path: string, message: string, suggestion: string): void => {
    invalid = true;
    addResolutionIssue(issues, {
      severity: "error",
      code: "invalid-selection",
      path,
      capability: null,
      message,
      suggestion,
    });
  };

  const raw = desired as unknown as Readonly<Record<string, unknown>>;
  if (raw.$schema !== PROJECT_CONFIG_SCHEMA_URI) {
    reject(
      "/$schema",
      `Unknown desired-config schema ${describeValue(raw.$schema)}.`,
      `Use ${PROJECT_CONFIG_SCHEMA_URI}.`,
    );
  }
  if (raw.schemaVersion !== 2) {
    reject(
      "/schemaVersion",
      `Unsupported desired-config schema version ${describeValue(raw.schemaVersion)}.`,
      "Use schemaVersion 2.",
    );
  }
  if (typeof desired.name !== "string") {
    reject("/name", "Project name must be a string.", "Provide a portable project name.");
  } else if (desired.name !== desired.name.trim()) {
    reject(
      "/name",
      "Project name must not have leading or trailing whitespace.",
      "Remove the padding; the persisted config contract rejects it.",
    );
  }
  if (!isClosedOption(PROJECT_MODES, desired.mode)) {
    reject(
      "/mode",
      `Unknown project mode ${describeValue(desired.mode)}.`,
      `Use one of: ${closedOptions(PROJECT_MODES)}.`,
    );
  }

  const packageManager: unknown = desired.packageManager;
  if (
    !isRecord(packageManager) ||
    typeof packageManager.name !== "string" ||
    typeof packageManager.version !== "string"
  ) {
    reject(
      "/packageManager",
      "Package manager must declare a string name and version.",
      "Use the supported Bun package manager binding.",
    );
  } else {
    for (const key of unknownKeys(packageManager, PACKAGE_MANAGER_KEYS)) {
      reject(
        `/packageManager/${key}`,
        `Unknown package manager field ${key}.`,
        `Use only: ${PACKAGE_MANAGER_KEYS.join(", ")}.`,
      );
    }
  }

  if (!Array.isArray(desired.apps)) {
    reject("/apps", "Applications must be an array.", "Declare at least one application.");
  } else {
    desired.apps.forEach((app, index) => {
      const entry: unknown = app;
      const path = `/apps/${
        isRecord(entry) && typeof entry.id === "string" && entry.id.length > 0 ? entry.id : index
      }`;
      if (!isRecord(entry) || typeof entry.id !== "string") {
        reject(`${path}/id`, "Application id must be a string.", "Use a portable app id.");
      } else if (entry.id !== entry.id.trim()) {
        reject(
          `${path}/id`,
          "Application id must not have leading or trailing whitespace.",
          "Remove the padding; the persisted config contract rejects it.",
        );
      }
      if (isRecord(entry)) {
        for (const key of unknownKeys(entry, APP_KEYS)) {
          reject(
            `${path}/${key}`,
            `Unknown application field ${key}.`,
            `Use only: ${APP_KEYS.join(", ")}.`,
          );
        }
      }
      if (!isRecord(entry) || !isClosedOption(APP_TARGETS, entry.target)) {
        reject(
          `${path}/target`,
          `Unknown application target ${describeValue(
            isRecord(entry) ? entry.target : undefined,
          )}.`,
          `Use one of: ${closedOptions(APP_TARGETS)}.`,
        );
      }
      if (!isRecord(entry) || !isClosedOption(DEPLOY_TARGETS, entry.deploy)) {
        reject(
          `${path}/deploy`,
          `Unknown deploy target ${describeValue(isRecord(entry) ? entry.deploy : undefined)}.`,
          `Use one of: ${closedOptions(DEPLOY_TARGETS)}.`,
        );
      }
    });
  }

  const backend: unknown = desired.backend;
  if (backend !== false) {
    if (!isRecord(backend)) {
      reject(
        "/backend",
        "Backend must be false or a backend binding object.",
        "Set backend to false or declare a host app, runtime, and database.",
      );
    } else {
      if (typeof backend.hostApp !== "string") {
        reject("/backend/hostApp", "Backend host app must be a string.", "Name a selected app.");
      } else if (backend.hostApp !== backend.hostApp.trim()) {
        reject(
          "/backend/hostApp",
          "Backend host app must not have leading or trailing whitespace.",
          "Remove the padding; the persisted config contract rejects it.",
        );
      }
      for (const key of unknownKeys(backend, BACKEND_KEYS)) {
        reject(
          `/backend/${key}`,
          `Unknown backend field ${key}.`,
          `Use only: ${BACKEND_KEYS.join(", ")}.`,
        );
      }
      if (!isClosedOption(DATABASE_PROVIDERS, backend.database)) {
        reject(
          "/backend/database",
          `Unknown database provider ${describeValue(backend.database)}.`,
          `Use one of: ${closedOptions(DATABASE_PROVIDERS)}.`,
        );
      }
    }
  }

  const capabilities: unknown = desired.capabilities;
  if (!isRecord(capabilities)) {
    reject(
      "/capabilities",
      "Capabilities must be an object.",
      "Provide a capability selection object.",
    );
    return invalid;
  }

  for (const capability of BOOLEAN_CAPABILITIES) {
    const value = capabilities[capability];
    if (value !== undefined && typeof value !== "boolean") {
      reject(
        `/capabilities/${capability}`,
        `${capability} must be a boolean.`,
        "Use true or false.",
      );
    }
  }

  for (const capability of Object.keys(capabilities)) {
    if ((CAPABILITY_IDS as readonly string[]).includes(capability)) continue;
    reject(
      `/capabilities/${capability}`,
      `Unknown capability ${capability}.`,
      `Use one of: ${CAPABILITY_IDS.join(", ")}.`,
    );
  }

  const cache = capabilities.cache;
  if (cache !== undefined && !isClosedOption(CACHE_PROVIDERS, cache)) {
    reject(
      "/capabilities/cache",
      `Unknown cache provider ${describeValue(cache)}.`,
      `Use one of: ${closedOptions(CACHE_PROVIDERS)}.`,
    );
  }

  const featureFlags = capabilities.featureFlags;
  if (featureFlags !== undefined && featureFlags !== false) {
    if (!isRecord(featureFlags) || !isClosedOption(FEATURE_FLAG_PROVIDERS, featureFlags.provider)) {
      reject(
        "/capabilities/featureFlags/provider",
        `Unknown feature flag provider ${describeValue(
          isRecord(featureFlags) ? featureFlags.provider : featureFlags,
        )}.`,
        `Use one of: ${closedOptions(FEATURE_FLAG_PROVIDERS)}, or false.`,
      );
    }
    if (isRecord(featureFlags)) {
      for (const key of unknownKeys(featureFlags, FEATURE_FLAG_KEYS)) {
        reject(
          `/capabilities/featureFlags/${key}`,
          `Unknown feature flag field ${key}.`,
          `Use only: ${FEATURE_FLAG_KEYS.join(", ")}.`,
        );
      }
    }
  }

  const jobs = capabilities.jobs;
  if (jobs !== undefined && jobs !== false) {
    if (!isRecord(jobs) || typeof jobs.userFacingApi !== "boolean") {
      reject(
        "/capabilities/jobs/userFacingApi",
        "Jobs require an explicit userFacingApi boolean.",
        "Set userFacingApi to true or false, or disable jobs.",
      );
    }
    if (isRecord(jobs)) {
      for (const key of unknownKeys(jobs, JOB_KEYS)) {
        reject(
          `/capabilities/jobs/${key}`,
          `Unknown jobs field ${key}.`,
          `Use only: ${JOB_KEYS.join(", ")}.`,
        );
      }
    }
  }

  const billing = capabilities.billing;
  if (billing !== undefined && billing !== false) {
    if (
      !isRecord(billing) ||
      !Array.isArray(billing.providers) ||
      billing.providers.some((provider) => typeof provider !== "string")
    ) {
      reject(
        "/capabilities/billing/providers",
        "Billing providers must be an array of provider names.",
        "Select supported billing providers or disable billing.",
      );
    }
  }

  return invalid;
}
