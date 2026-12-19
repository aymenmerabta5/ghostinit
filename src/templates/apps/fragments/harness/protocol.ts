import { file, type TemplateFile } from "../../../shared.js";

export type HarnessPlatformTarget = "expo" | "desktop";
export type HarnessPlatformMode = "monorepo" | "single";

export function harnessProtocolContent(): string {
  return `export interface HarnessSessionCursor {
  readonly sessionId: string;
  readonly nextIndex: number;
}

export interface HarnessInvokeResult {
  readonly message: string;
  readonly session: HarnessSessionCursor;
  readonly status: "completed" | "waiting";
}

export interface HarnessTransportRequest {
  readonly body?: string;
  readonly method: "GET" | "POST";
  readonly signal?: AbortSignal;
}

export interface HarnessTransport {
  request(path: string, input: HarnessTransportRequest): Promise<Response>;
}

export interface HarnessInvokeOptions {
  readonly onText?: (text: string) => void;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

type JsonObject = Record<string, unknown>;
type HarnessEvent = { readonly type: string; readonly data: JsonObject };

const MAX_MESSAGE_LENGTH = 64 * 1024;
const MAX_EVENT_BATCH_BYTES = 2 * 1024 * 1024;
const SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;

export class HarnessClientError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "HarnessClientError";
    this.status = status;
  }
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new HarnessClientError("The Harness request was cancelled.");
}

async function pause(ms: number, signal: AbortSignal | undefined): Promise<void> {
  throwIfAborted(signal);
  await new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new HarnessClientError("The Harness request was cancelled."));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

async function responseError(response: Response): Promise<HarnessClientError> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_EVENT_BATCH_BYTES) {
    return new HarnessClientError("The Harness service returned an oversized error.", response.status);
  }
  const source = await response.text();
  if (source.length > MAX_EVENT_BATCH_BYTES) {
    return new HarnessClientError("The Harness service returned an oversized error.", response.status);
  }
  try {
    const value: unknown = JSON.parse(source);
    if (isObject(value)) {
      const message = text(value.error) ?? text(value.message);
      if (message) return new HarnessClientError(message, response.status);
    }
  } catch {
    // Non-JSON upstream failures use the stable status fallback below.
  }
  return new HarnessClientError("Harness request failed with status " + String(response.status) + ".", response.status);
}

async function expectSuccess(response: Response): Promise<Response> {
  if (!response.ok) throw await responseError(response);
  return response;
}

async function acceptedSessionId(response: Response, fallback: string | null): Promise<string> {
  const source = await response.text();
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new HarnessClientError("The Harness service returned invalid JSON.", response.status);
  }
  const fromBody = isObject(value) ? text(value.sessionId) : null;
  const candidate = fallback ?? fromBody ?? response.headers.get("x-eve-session-id");
  if (!candidate || !SESSION_ID_PATTERN.test(candidate)) {
    throw new HarnessClientError("The Harness service omitted a valid session id.", response.status);
  }
  return candidate;
}

function parseEvents(source: string): HarnessEvent[] {
  if (source.length > MAX_EVENT_BATCH_BYTES) {
    throw new HarnessClientError("The Harness event batch is too large.");
  }
  const events: HarnessEvent[] = [];
  for (const line of source.split("\\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let value: unknown;
    try {
      value = JSON.parse(trimmed);
    } catch {
      throw new HarnessClientError("The Harness event stream contained invalid JSON.");
    }
    if (!isObject(value) || typeof value.type !== "string") {
      throw new HarnessClientError("The Harness event stream contained an invalid event.");
    }
    events.push({ type: value.type, data: isObject(value.data) ? value.data : {} });
  }
  return events;
}

function failureMessage(event: HarnessEvent): string {
  return text(event.data.message) ?? text(event.data.error) ?? "The Harness session failed.";
}

export function createHarnessClient(transport: HarnessTransport) {
  return {
    async invoke(
      message: string,
      previous: HarnessSessionCursor | null = null,
      options: HarnessInvokeOptions = {},
    ): Promise<HarnessInvokeResult> {
      const normalized = message.trim();
      if (!normalized) throw new HarnessClientError("Enter a message for Harness.");
      if (normalized.length > MAX_MESSAGE_LENGTH) throw new HarnessClientError("The Harness message is too large.");
      if (previous && !SESSION_ID_PATTERN.test(previous.sessionId)) {
        throw new HarnessClientError("The saved Harness session id is invalid.");
      }
      if (previous && (!Number.isSafeInteger(previous.nextIndex) || previous.nextIndex < 0)) {
        throw new HarnessClientError("The saved Harness stream cursor is invalid.");
      }

      throwIfAborted(options.signal);
      const postPath = previous
        ? "/api/agent/harness/v1/session/" + encodeURIComponent(previous.sessionId)
        : "/api/agent/harness/v1/session";
      const accepted = await expectSuccess(
        await transport.request(postPath, {
          body: JSON.stringify({ message: normalized }),
          method: "POST",
          signal: options.signal,
        }),
      );
      const sessionId = await acceptedSessionId(accepted, previous?.sessionId ?? null);
      let nextIndex = previous?.nextIndex ?? 0;
      let assistantMessage = "";
      const deadline = Date.now() + (options.timeoutMs ?? 120_000);

      for (;;) {
        throwIfAborted(options.signal);
        if (Date.now() > deadline) throw new HarnessClientError("Timed out waiting for Harness.");
        const streamPath =
          "/api/agent/harness/v1/session/" +
          encodeURIComponent(sessionId) +
          "/stream?startIndex=" +
          String(nextIndex) +
          "&includeTailIndex=1";
        const stream = await expectSuccess(
          await transport.request(streamPath, { method: "GET", signal: options.signal }),
        );
        const declared = Number(stream.headers.get("content-length") ?? "0");
        if (Number.isFinite(declared) && declared > MAX_EVENT_BATCH_BYTES) {
          throw new HarnessClientError("The Harness event batch is too large.", stream.status);
        }
        const events = parseEvents(await stream.text());
        // The authenticated stack reports the streamed tail index. A resumed
        // cursor below the tail must advance past it instead of re-counting only
        // the events in this response. Missing or stale headers fall back to the
        // counted batch.
        const tailHeader = stream.headers.get("x-eve-stream-tail-index");
        const tailIndex =
          tailHeader === null || tailHeader.trim() === "" ? Number.NaN : Number(tailHeader);
        if (Number.isSafeInteger(tailIndex) && tailIndex >= nextIndex) {
          nextIndex = tailIndex + 1;
        } else {
          nextIndex += events.length;
        }

        for (const event of events) {
          if (event.type === "message.appended") {
            assistantMessage =
              text(event.data.message) ??
              (assistantMessage + (text(event.data.messageDelta) ?? ""));
            options.onText?.(assistantMessage);
          } else if (event.type === "message.completed") {
            assistantMessage = text(event.data.message) ?? assistantMessage;
            options.onText?.(assistantMessage);
          } else if (event.type === "session.failed" || event.type === "turn.failed") {
            throw new HarnessClientError(failureMessage(event));
          } else if (event.type === "session.completed" || event.type === "session.waiting") {
            return {
              message: assistantMessage,
              session: { sessionId, nextIndex },
              status: event.type === "session.completed" ? "completed" : "waiting",
            };
          }
        }
        await pause(250, options.signal);
      }
    },
  };
}
`;
}

export function harnessProtocolAcceptanceContent(protocolImport: string): string {
  return `import { describe, expect, test } from "bun:test";
import { createHarnessClient, type HarnessTransport } from "${protocolImport}";

describe("Harness platform client", () => {
  test("invokes only the authenticated application facade and consumes a bounded event batch", async () => {
    const requests: Array<{ path: string; body?: string; method: string }> = [];
    const transport: HarnessTransport = {
      async request(path, input) {
        requests.push({ path, body: input.body, method: input.method });
        if (input.method === "POST") {
          return Response.json(
            { ok: true, sessionId: "wrun_platform" },
            { status: 202, headers: { "x-eve-session-id": "wrun_platform" } },
          );
        }
        const body = [
          { type: "message.received", data: { message: "Hello" } },
          { type: "message.appended", data: { messageDelta: "Hi", message: "Hi" } },
          { type: "message.completed", data: { message: "Hi there" } },
          { type: "session.waiting", data: {} },
        ].map((event) => JSON.stringify(event)).join("\\n") + "\\n";
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/x-ndjson", "x-eve-stream-tail-index": "3" },
        });
      },
    };

    const result = await createHarnessClient(transport).invoke("Hello", null, { timeoutMs: 1_000 });
    expect(result).toEqual({
      message: "Hi there",
      session: { sessionId: "wrun_platform", nextIndex: 4 },
      status: "waiting",
    });
    expect(requests[0]).toEqual({
      path: "/api/agent/harness/v1/session",
      body: JSON.stringify({ message: "Hello" }),
      method: "POST",
    });
    expect(requests[1]?.path).toBe(
      "/api/agent/harness/v1/session/wrun_platform/stream?startIndex=0&includeTailIndex=1",
    );
    expect(requests.every(({ path }) => path.startsWith("/api/agent/harness/v1/"))).toBe(true);
  });

  test("resumes a saved cursor below the streamed tail without re-counting the batch", async () => {
    const requests: string[] = [];
    const transport: HarnessTransport = {
      async request(path, input) {
        requests.push(\`\${input.method} \${path}\`);
        if (input.method === "POST") {
          return Response.json({ sessionId: "wrun_resume" }, { status: 202 });
        }
        const body =
          [
            { type: "message.completed", data: { message: "Resumed" } },
            { type: "session.waiting", data: {} },
          ]
            .map((event) => JSON.stringify(event))
            .join("\\n") + "\\n";
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/x-ndjson", "x-eve-stream-tail-index": "9" },
        });
      },
    };

    const result = await createHarnessClient(transport).invoke(
      "Continue",
      { sessionId: "wrun_resume", nextIndex: 4 },
      { timeoutMs: 1_000 },
    );
    expect(result.session).toEqual({ sessionId: "wrun_resume", nextIndex: 10 });
    expect(requests[1]).toBe(
      "GET /api/agent/harness/v1/session/wrun_resume/stream?startIndex=4&includeTailIndex=1",
    );
  });

  test("falls back to the counted batch when the tail header is missing or behind the cursor", async () => {
    const transport: HarnessTransport = {
      async request(_path, input) {
        if (input.method === "POST") {
          return Response.json({ sessionId: "wrun_fallback" }, { status: 202 });
        }
        const body =
          [
            { type: "message.completed", data: { message: "Counted" } },
            { type: "session.waiting", data: {} },
          ]
            .map((event) => JSON.stringify(event))
            .join("\\n") + "\\n";
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/x-ndjson", "x-eve-stream-tail-index": "1" },
        });
      },
    };

    const result = await createHarnessClient(transport).invoke(
      "Continue",
      { sessionId: "wrun_fallback", nextIndex: 5 },
      { timeoutMs: 1_000 },
    );
    expect(result.session).toEqual({ sessionId: "wrun_fallback", nextIndex: 7 });
  });
});
`;
}

export function harnessProtocolFile(
  target: HarnessPlatformTarget,
  mode: HarnessPlatformMode,
): TemplateFile {
  const path =
    target === "expo"
      ? mode === "monorepo"
        ? "apps/mobile/src/lib/harness-protocol.ts"
        : "src/lib/harness-protocol.ts"
      : mode === "monorepo"
        ? "apps/desktop/src/renderer/lib/harness-protocol.ts"
        : "src/renderer/lib/harness-protocol.ts";
  return file(path, harnessProtocolContent());
}

export function harnessProtocolAcceptanceFile(
  target: HarnessPlatformTarget,
  mode: HarnessPlatformMode,
): TemplateFile {
  const root =
    target === "expo"
      ? mode === "monorepo"
        ? "apps/mobile/"
        : ""
      : mode === "monorepo"
        ? "apps/desktop/"
        : "";
  const protocolImport =
    target === "expo" ? "../src/lib/harness-protocol" : "../src/renderer/lib/harness-protocol";
  return file(
    `${root}tests/harness-client.test.ts`,
    harnessProtocolAcceptanceContent(protocolImport),
  );
}
