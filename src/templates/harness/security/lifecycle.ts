import { file, type TemplateFile } from "../../shared.js";
import type { FrameworkName, ProjectMode } from "../../../lib/addons.js";

function emittedExtension(mode: ProjectMode): string {
  return mode === "monorepo" ? ".js" : "";
}

export function harnessLifecycleCallbackFile(mode: ProjectMode): TemplateFile {
  const base = mode === "monorepo" ? "packages/api/src/harness" : "src/server/harness";
  const serviceImport =
    mode === "monorepo" ? "@repo/services/harness" : "@/server/services/harness";
  const ext = emittedExtension(mode);
  return file(
    `${base}/lifecycle-callback.ts`,
    `import "server-only";
import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { agentAdmissionPort } from "./admission-adapter${ext}";
import {
  isValidHarnessAdmissionLeaseId,
  isValidHarnessRuntimeEventId,
  isValidHarnessRuntimeEventType,
  isValidHarnessSessionId,
} from "${serviceImport}";

const MAX_CALLBACK_BYTES = 4 * 1024;
const MAX_SIGNATURE_AGE_MS = 5 * 60_000;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type JsonObject = Record<string, unknown>;

function privateResponse(status: number, code: string, message: string): Response {
  return Response.json(
    { ok: false, code, error: message },
    { status, headers: { "Cache-Control": "private, no-store", Pragma: "no-cache" } },
  );
}

function configuredSecret(): string | null {
  const value = process.env.HARNESS_INTERNAL_AUTH_SECRET?.trim();
  return value && value.length >= 32 && !value.startsWith("REPLACE_WITH") ? value : null;
}

async function readBoundedBody(request: Request): Promise<Uint8Array | null> {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const length = Number(declared);
    if (!Number.isSafeInteger(length) || length < 0 || length > MAX_CALLBACK_BYTES) return null;
  }
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > MAX_CALLBACK_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function authenticated(request: Request, body: Uint8Array, secret: string): boolean {
  const timestamp = request.headers.get("x-ghostinit-harness-timestamp") ?? "";
  const signature = request.headers.get("x-ghostinit-harness-signature") ?? "";
  if (!/^\\d{13}$/.test(timestamp) || !SIGNATURE_PATTERN.test(signature)) return false;
  const timestampMs = Number(timestamp);
  if (!Number.isSafeInteger(timestampMs) || Math.abs(Date.now() - timestampMs) > MAX_SIGNATURE_AGE_MS) {
    return false;
  }
  const expected = createHmac("sha256", secret)
    .update(timestamp)
    .update(".")
    .update(body)
    .digest("base64url");
  const expectedBytes = Buffer.from(expected, "ascii");
  const receivedBytes = Buffer.from(signature, "ascii");
  return expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}

function asObject(bytes: Uint8Array): JsonObject | null {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

export async function handleHarnessLifecycleCallback(request: Request): Promise<Response> {
  if (request.method !== "POST") return privateResponse(405, "method_not_allowed", "Method not allowed.");
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    return privateResponse(415, "unsupported_media_type", "Expected application/json.");
  }
  const secret = configuredSecret();
  if (!secret) return privateResponse(503, "harness_not_configured", "Harness lifecycle authentication is not configured.");
  const bytes = await readBoundedBody(request);
  if (!bytes) return privateResponse(413, "payload_too_large", "Request body is too large.");
  if (!authenticated(request, bytes, secret)) {
    return privateResponse(401, "invalid_lifecycle_signature", "Invalid Harness lifecycle signature.");
  }
  const value = asObject(bytes);
  if (!value) return privateResponse(400, "invalid_lifecycle_event", "Invalid Harness lifecycle event.");
  const eventAtValue = value.eventAt;
  const eventId = value.eventId;
  const eventType = value.eventType;
  const harnessSessionId = value.harnessSessionId;
  const leaseId = value.leaseId;
  if (
    typeof eventAtValue !== "string" ||
    typeof eventId !== "string" ||
    typeof eventType !== "string" ||
    typeof harnessSessionId !== "string" ||
    (leaseId !== undefined && typeof leaseId !== "string") ||
    !isValidHarnessRuntimeEventId(eventId) ||
    !isValidHarnessRuntimeEventType(eventType) ||
    !isValidHarnessSessionId(harnessSessionId) ||
    (typeof leaseId === "string" && !isValidHarnessAdmissionLeaseId(leaseId))
  ) {
    return privateResponse(400, "invalid_lifecycle_event", "Invalid Harness lifecycle event.");
  }
  const eventAt = new Date(eventAtValue);
  const now = new Date();
  // eventAt is Harness-owned metadata. Do not compare it with the application
  // clock: durable steps may run on a host whose wall clock is skewed. Replay
  // protection is the signed request timestamp plus the durable event-id fence.
  if (!Number.isFinite(eventAt.getTime())) {
    return privateResponse(400, "invalid_lifecycle_event", "Invalid Harness lifecycle event timestamp.");
  }
  try {
    await agentAdmissionPort.recordRuntimeEvent({
      eventAt,
      eventId,
      eventType,
      harnessSessionId,
      ...(typeof leaseId === "string" ? { leaseId } : {}),
      receivedAt: now,
    });
  } catch {
    return privateResponse(503, "harness_lifecycle_unavailable", "Harness lifecycle storage is unavailable.");
  }
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "private, no-store", Pragma: "no-cache" },
  });
}
`,
  );
}

export function harnessLifecycleCallbackRouteFile(
  mode: ProjectMode,
  framework: FrameworkName,
): TemplateFile {
  if (framework === "tanstack-start") {
    const root = mode === "monorepo" ? "apps/web/src" : "src";
    return file(
      `${root}/routes/api/agent/internal/harness-lifecycle.ts`,
      `import { createServerOnlyFn } from "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

const dispatchLifecycleCallback = createServerOnlyFn(
  async (request: Request): Promise<Response> => {
    const { handleHarnessLifecycleCallback } = await import("@/server/http/harness.server");
    return await handleHarnessLifecycleCallback(request);
  },
);

export const Route = createFileRoute("/api/agent/internal/harness-lifecycle")({
  server: {
    handlers: {
      POST: ({ request }: { request: Request }) => dispatchLifecycleCallback(request),
    },
  },
});
`,
    );
  }
  const path =
    mode === "monorepo"
      ? "apps/web/src/app/api/agent/internal/harness-lifecycle/route.ts"
      : "src/app/api/agent/internal/harness-lifecycle/route.ts";
  const callbackImport = mode === "monorepo" ? "@repo/api/harness" : "@/server/harness";
  return file(
    path,
    `import { handleHarnessLifecycleCallback } from "${callbackImport}";

export async function POST(request: Request): Promise<Response> {
  return await handleHarnessLifecycleCallback(request);
}
`,
  );
}

export function harnessAdmissionReconcilerFile(mode: ProjectMode): TemplateFile {
  const base = mode === "monorepo" ? "packages/api/src/harness" : "src/server/harness";
  const serviceImport =
    mode === "monorepo" ? "@repo/services/harness" : "@/server/services/harness";
  const ext = emittedExtension(mode);
  return file(
    `${base}/admission-reconcile.ts`,
    `import "server-only";
import { Buffer } from "node:buffer";
import { terminalHarnessEvent, type TerminalHarnessEvent } from "./admission-stream${ext}";
import type {
  AgentAdmissionPort,
  AgentRuntimeAdmissionPort,
  AgentSessionActor,
} from "${serviceImport}";

const PROXY_USERNAME = "ghostinit-web-proxy";
const MAX_TAIL_BYTES = 64 * 1024;
const PROBE_TIMEOUT_MS = 5_000;

type TailProbe =
  | { readonly state: "active" | "unknown" }
  | { readonly event: TerminalHarnessEvent; readonly state: "terminal" };

function proxyAuthorization(secret: string): string {
  return "Basic " + Buffer.from(PROXY_USERNAME + ":" + secret, "utf8").toString("base64");
}

async function readBoundedText(response: Response): Promise<string | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let result = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      result += decoder.decode(chunk.value, { stream: true });
      if (result.length > MAX_TAIL_BYTES) {
        await reader.cancel();
        return null;
      }
    }
    result += decoder.decode();
    return result.length <= MAX_TAIL_BYTES ? result : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function probeDurableTail(origin: string, secret: string, sessionId: string): Promise<TailProbe> {
  const url = new URL(
    "/eve/v1/session/" + encodeURIComponent(sessionId) +
      "/stream?startIndex=-1&includeTailIndex=1",
    origin,
  );
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/x-ndjson", Authorization: proxyAuthorization(secret) },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
  } catch {
    return { state: "unknown" };
  }
  if (!response.ok) return { state: "unknown" };
  const text = await readBoundedText(response);
  if (text === null) return { state: "unknown" };
  const lines = text.split(/\\r?\\n/).filter(Boolean);
  const tail = lines.at(-1);
  if (!tail) return { state: "unknown" };
  const event = terminalHarnessEvent(tail);
  return event ? { event, state: "terminal" } : { state: "active" };
}

/**
 * Expiry is only a recovery trigger. A bound lease is never reclaimed from its
 * timestamp alone: the private Harness stream must prove a waiting/terminal tail.
 * An unavailable or active runtime is fenced by renewal and admission remains
 * fail-closed, including when no browser ever attached to the public stream.
 */
export async function reconcileExpiredHarnessAdmissions(input: {
  readonly actor: AgentSessionActor;
  readonly admission: AgentAdmissionPort & AgentRuntimeAdmissionPort;
  readonly origin: string;
  readonly secret: string;
}): Promise<void> {
  const inspectedAt = new Date();
  const expired = await input.admission.listExpiredBoundSessions({
    actor: input.actor,
    inspectedAt,
  });
  const sessions = new Map<string, string[]>();
  for (const entry of expired) {
    const leases = sessions.get(entry.harnessSessionId) ?? [];
    leases.push(entry.leaseId);
    sessions.set(entry.harnessSessionId, leases);
  }
  for (const [harnessSessionId, leaseIds] of sessions) {
    const probe = await probeDurableTail(input.origin, input.secret, harnessSessionId);
    if (probe.state === "terminal") {
      const [firstLeaseId] = leaseIds;
      if (probe.event.eventId && firstLeaseId) {
        await input.admission.recordRuntimeEvent({
          eventAt: probe.event.eventAt,
          eventId: probe.event.eventId,
          eventType: probe.event.eventType,
          harnessSessionId,
          leaseId: firstLeaseId,
          receivedAt: new Date(),
        });
      }
      for (const leaseId of leaseIds) {
        await input.admission.releaseSession({
          actor: input.actor,
          harnessSessionId,
          leaseId,
          releasedAt: new Date(),
        });
      }
      continue;
    }
    await input.admission.touchSession({
      actor: input.actor,
      harnessSessionId,
      touchedAt: new Date(),
    });
  }
}
`,
  );
}
