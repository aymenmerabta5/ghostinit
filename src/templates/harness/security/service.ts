import { file, type TemplateFile } from "../../shared.js";
import type { ProjectMode } from "../../../lib/addons.js";

export function harnessOwnershipServiceFile(mode: ProjectMode): TemplateFile {
  const path =
    mode === "monorepo"
      ? "packages/services/src/harness/ownership.ts"
      : "src/server/services/harness/ownership.ts";
  return file(
    path,
    `export interface AgentSessionActor {
  readonly authSessionId: string;
  readonly emailVerified: boolean;
  readonly organizationId: string | null;
  readonly teamId: string | null;
  readonly userId: string;
}

export interface AgentSessionOwnershipRecord {
  readonly createdAt: Date;
  readonly createdByAuthSessionId: string;
  readonly harnessSessionId: string;
  readonly organizationId: string | null;
  readonly teamId: string | null;
  readonly retiredAt: Date | null;
  readonly userId: string;
}

export interface ClaimAgentSessionInput {
  readonly actor: AgentSessionActor;
  readonly createdAt: Date;
  readonly harnessSessionId: string;
}

export interface AuthorizeAgentSessionInput {
  readonly actor: AgentSessionActor;
  readonly harnessSessionId: string;
}

export type AgentSessionClaimResult = "created" | "existing" | "conflict";

export interface AgentSessionOwnershipPort {
  authorize(input: AuthorizeAgentSessionInput): Promise<boolean>;
  claim(input: ClaimAgentSessionInput): Promise<AgentSessionClaimResult>;
  retire(input: AuthorizeAgentSessionInput & { readonly retiredAt: Date }): Promise<boolean>;
}

const HARNESS_SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;

export function isValidHarnessSessionId(value: string): boolean {
  return HARNESS_SESSION_ID_PATTERN.test(value);
}

export function sameAgentSessionOwner(
  record: Pick<AgentSessionOwnershipRecord, "organizationId" | "teamId" | "userId">,
  actor: Pick<AgentSessionActor, "organizationId" | "teamId" | "userId">,
): boolean {
  return (
    record.userId === actor.userId &&
    record.organizationId === actor.organizationId &&
    record.teamId === actor.teamId
  );
}
`,
  );
}

export function harnessAdmissionServiceFile(mode: ProjectMode): TemplateFile {
  const path =
    mode === "monorepo"
      ? "packages/services/src/harness/admission.ts"
      : "src/server/services/harness/admission.ts";
  return file(
    path,
    `import type { AgentSessionActor } from "./ownership${mode === "monorepo" ? ".js" : ""}";

export const HARNESS_OPERATION_RATE_WINDOW_MS = 60_000;
export const HARNESS_MAX_OPERATIONS_PER_WINDOW = 10;
export const HARNESS_MAX_CONCURRENT_OPERATIONS = 1;
export const HARNESS_ADMISSION_LEASE_MS = 5 * 60_000;

export type AgentPaidOperation = "create" | "follow" | "compact";
export type AgentPlan = "pro" | "sponsored";
export type AgentAdmissionErrorCode =
  | "HARNESS_ENTITLEMENT_UNSUPPORTED"
  | "HARNESS_ENTITLEMENT_REQUIRED"
  | "HARNESS_RATE_LIMITED"
  | "HARNESS_CONCURRENCY_LIMIT";

export type AgentAdmissionDecision =
  | { readonly ok: true; readonly leaseId: string; readonly plan: AgentPlan }
  | {
      readonly ok: false;
      readonly code: AgentAdmissionErrorCode;
      readonly retryAfterSeconds?: number;
    };

export interface ExpiredBoundAgentAdmission {
  readonly harnessSessionId: string;
  readonly leaseId: string;
}

export interface AgentRuntimeAdmissionEvent {
  readonly eventAt: Date;
  readonly eventId: string;
  readonly eventType: string;
  readonly harnessSessionId: string;
  readonly leaseId?: string;
  readonly receivedAt: Date;
}

export interface AgentAdmissionPort {
  admit(input: {
    readonly actor: AgentSessionActor;
    readonly harnessSessionId?: string;
    readonly operation: AgentPaidOperation;
    readonly requestedAt: Date;
  }): Promise<AgentAdmissionDecision>;
  bindSession(input: {
    readonly actor: AgentSessionActor;
    readonly boundAt: Date;
    readonly harnessSessionId: string;
    readonly leaseId: string;
  }): Promise<void>;
  listExpiredBoundSessions(input: {
    readonly actor: AgentSessionActor;
    readonly inspectedAt: Date;
  }): Promise<readonly ExpiredBoundAgentAdmission[]>;
  touchSession(input: {
    readonly actor: AgentSessionActor;
    readonly harnessSessionId: string;
    readonly touchedAt: Date;
  }): Promise<void>;
  release(input: {
    readonly actor: AgentSessionActor;
    readonly leaseId: string;
    readonly releasedAt: Date;
  }): Promise<void>;
  releaseSession(input: {
    readonly actor: AgentSessionActor;
    readonly harnessSessionId: string;
    readonly leaseId?: string;
    readonly releasedAt: Date;
  }): Promise<boolean>;
}

/**
 * Privileged sink called only by the HMAC-authenticated Harness runtime callback.
 * It intentionally accepts no browser/user identity: ownership is resolved
 * from the already-bound lease/session rows, never from callback JSON.
 */
export interface AgentRuntimeAdmissionPort {
  recordRuntimeEvent(input: AgentRuntimeAdmissionEvent): Promise<void>;
}

const HARNESS_RUNTIME_EVENT_ID_PATTERN = /^evt_[A-Za-z0-9_-]{8,80}$/;
const HARNESS_RUNTIME_EVENT_TYPE_PATTERN = /^[a-z][a-z0-9.]{0,63}$/;
const HARNESS_ADMISSION_LEASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const TERMINAL_HARNESS_RUNTIME_EVENTS = new Set([
  "session.waiting",
  "session.failed",
  "session.completed",
]);

export function isTerminalHarnessRuntimeEvent(eventType: string): boolean {
  return TERMINAL_HARNESS_RUNTIME_EVENTS.has(eventType);
}

export function isValidHarnessRuntimeEventId(value: string): boolean {
  return HARNESS_RUNTIME_EVENT_ID_PATTERN.test(value);
}

export function isValidHarnessRuntimeEventType(value: string): boolean {
  return HARNESS_RUNTIME_EVENT_TYPE_PATTERN.test(value);
}

export function isValidHarnessAdmissionLeaseId(value: string): boolean {
  return HARNESS_ADMISSION_LEASE_ID_PATTERN.test(value);
}

export function isPaidAgentOperation(value: string): value is AgentPaidOperation {
  return value === "create" || value === "follow" || value === "compact";
}
`,
  );
}

export function harnessOwnershipServiceIndexFile(mode: ProjectMode): TemplateFile {
  const path =
    mode === "monorepo"
      ? "packages/services/src/harness/index.ts"
      : "src/server/services/harness/index.ts";
  return file(
    path,
    `export {
  isValidHarnessSessionId,
  sameAgentSessionOwner,
  type AgentSessionActor,
  type AgentSessionClaimResult,
  type AgentSessionOwnershipPort,
  type AgentSessionOwnershipRecord,
  type AuthorizeAgentSessionInput,
  type ClaimAgentSessionInput,
} from "./ownership${mode === "monorepo" ? ".js" : ""}";
export {
  HARNESS_ADMISSION_LEASE_MS,
  HARNESS_MAX_CONCURRENT_OPERATIONS,
  HARNESS_MAX_OPERATIONS_PER_WINDOW,
  HARNESS_OPERATION_RATE_WINDOW_MS,
  isPaidAgentOperation,
  type AgentAdmissionDecision,
  type AgentAdmissionErrorCode,
  type AgentAdmissionPort,
  type AgentRuntimeAdmissionEvent,
  type AgentRuntimeAdmissionPort,
  type AgentPaidOperation,
  type AgentPlan,
  type ExpiredBoundAgentAdmission,
  isTerminalHarnessRuntimeEvent,
  isValidHarnessAdmissionLeaseId,
  isValidHarnessRuntimeEventId,
  isValidHarnessRuntimeEventType,
} from "./admission${mode === "monorepo" ? ".js" : ""}";
`,
  );
}
