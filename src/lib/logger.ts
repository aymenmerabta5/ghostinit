// @allow-long 390: secret-safe redaction keeps URL, value-shape, assignment, structured JSON and taint-aware recursion rules in one auditable pipeline
/**
 * Secret-safe console logger.
 *
 * - Writes informational logs to stderr so stdout stays JSON-clean.
 * - Redacts values that look like secrets from structured data.
 * - Respects --json and --quiet global flags.
 */

import type { Writable } from "node:stream";
import {
  SECRET_SUBSTRINGS,
  SECRET_PATTERN,
  looksLikeSecret as looksLikeSecretFromConstants,
} from "./constants.js";

type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const DEFAULT_LEVEL: LogLevel = "info";

export interface LoggerOptions {
  level?: LogLevel;
  json?: boolean;
  quiet?: boolean;
  out?: Writable["write"];
}

// Re-export for backwards compat and for tests that import from logger
export { SECRET_SUBSTRINGS };
export const SECRET_REGEX = SECRET_PATTERN;

export function looksLikeSecret(key: string): boolean {
  return looksLikeSecretFromConstants(key);
}

const EMBEDDED_URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s<>"'`]+/gi;
const TRAILING_URL_PUNCTUATION = /[),.;!?]+$/;

function redactUrl(value: string): string {
  try {
    const url = new URL(value);
    let changed = false;
    if (url.username) {
      url.username = "***";
      changed = true;
    }
    if (url.password) {
      url.password = "***";
      changed = true;
    }
    for (const param of Array.from(url.searchParams.keys())) {
      if (looksLikeSecretFromConstants(param)) {
        url.searchParams.set(param, "***");
        changed = true;
      }
    }
    if (url.hash.length > 1) {
      const fragment = new URLSearchParams(url.hash.slice(1));
      let fragmentChanged = false;
      for (const param of Array.from(fragment.keys())) {
        if (looksLikeSecretFromConstants(param)) {
          fragment.set(param, "***");
          fragmentChanged = true;
        }
      }
      if (fragmentChanged) {
        url.hash = fragment.toString();
        changed = true;
      }
    }
    return changed ? url.toString() : value;
  } catch {
    return value;
  }
}

function redactUrlToken(value: string): string {
  return value.replace(EMBEDDED_URL_PATTERN, (candidate) => {
    const trailing = candidate.match(TRAILING_URL_PUNCTUATION)?.[0] ?? "";
    const url = trailing ? candidate.slice(0, -trailing.length) : candidate;
    return `${redactUrl(url)}${trailing}`;
  });
}

type SecretReplacer = (match: string, prefix?: string) => string;

const MASK: SecretReplacer = () => "***";

/**
 * Metadata containers whose names merely mention secrets. Their contents are
 * descriptions (references, paths, fields), not secret material, so the name
 * itself does not taint the subtree. Values inside still go through ordinary
 * value-shape redaction, and a genuinely secret-named child (for example
 * `secret: { value }`) stays masked.
 */
const READABLE_METADATA_KEYS: ReadonlySet<string> = new Set([
  "secretOperations",
  "secretReferences",
]);
// Connection-string form keeps the scheme+user so the log stays useful.
const MASK_URL_CREDENTIALS: SecretReplacer = (match, prefix) =>
  typeof prefix === "string" ? `${prefix}:***@` : "***";

/**
 * Redact secret-shaped substrings from a free-text value.
 *
 * Key-based redaction only catches `{ apiKey: "..." }`. It misses a secret
 * carried under a benign key (`{ note: "sk_live_..." }`) or interpolated into a
 * message. SECRET_VALUE_PATTERNS covers the common issued-credential shapes.
 */
const SECRET_VALUE_PATTERNS: Array<[RegExp, SecretReplacer]> = [
  // PEM private-key blocks (RSA/EC/OPENSSH/ENCRYPTED/PGP ...). Multi-line, so it
  // runs before the line-oriented assignment rule below.
  [
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$)/g,
    MASK,
  ],
  // Provider-issued keys: sk_live_, pk_test_, whsec_, rk_, pdl_ntf_, phc_, re_, polar_...
  [/\b(?:sk|pk|rk|whsec|psk)_[A-Za-z0-9_]{8,}/g, MASK],
  [/\bpdl_[A-Za-z0-9_]{8,}/g, MASK],
  [/\bpolar_[A-Za-z0-9_]{8,}/g, MASK],
  [/\b(?:phc|re)_[A-Za-z0-9_]{16,}/g, MASK],
  // Bearer tokens and JWTs
  [/\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, MASK],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/g, MASK],
  // HTTP authentication: the opaque credential follows the scheme word, which
  // the generic assignment rule would otherwise leave in place.
  [
    /\b((?:proxy-)?authorization\s*[:=]\s*)(?:basic|bearer|digest|negotiate|ntlm)\s+[A-Za-z0-9._~+/=-]+/gi,
    (match, header) => `${header ?? ""}***`,
  ],
  // Standalone "Basic <base64>": require a mixed-case, long token so ordinary
  // prose such as "Basic authentication failed" is not redacted.
  [
    /\bBasic\s+(?=[A-Za-z0-9+/=]{8,}(?![A-Za-z0-9+/=]))(?=[A-Za-z0-9+/=]*[A-Z])(?=[A-Za-z0-9+/=]*[a-z])[A-Za-z0-9+/=]+/g,
    MASK,
  ],
  // postgres://user:password@host — credentials embedded in a connection string
  [/\b([a-z][a-z0-9+.-]*:\/\/[^:\s/]+):[^@\s]+@/gi, MASK_URL_CREDENTIALS],
];
// Keys may be JSON-quoted (`"password":`) or escaped inside a JSON string
// (`\"password\":`), and values may be quoted the same way. A key may start
// with a digit or underscore (`2fa_secret`, `_secret`) and may be long: the
// secret marker can appear past 64 characters. The 256-character cap keeps
// backtracking bounded on long free text. Separator whitespace never crosses a
// line break: `config:` followed by a newline is a section header, not an
// assignment whose value is the next line's key.
const SECRET_ASSIGNMENT_PATTERN =
  /\b([A-Za-z0-9_][A-Za-z0-9_.-]{0,255})(\\?["']?[ \t]*(?:=|:)[ \t]*)(\\?"(?:[^"\\\r\n]|\\.)*\\?"|\\?'(?:[^'\\\r\n]|\\.)*\\?'|[^\s,;&}]+)/;

// A secret-named key whose value is an object/array needs bracket-aware
// handling: a regex cannot match balanced braces, so
// `{"secret": {"value": "hunter2"}}` would otherwise leave the nested value
// untouched.
const STRUCTURED_ASSIGNMENT_HEADER =
  /\b([A-Za-z0-9_][A-Za-z0-9_.-]{0,255})(\\?["']?[ \t]*(?:=|:)[ \t]*)(?=[{[])/g;

/** Index just past the balanced `{...}`/`[...]` that starts at `start`. */
function findStructuredValueEnd(text: string, start: number): number {
  const closers: string[] = [];
  let quote: string | undefined;
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (quote !== undefined) {
      if (char === "\\") {
        index += 2;
        continue;
      }
      if (char === quote) quote = undefined;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "{") {
      closers.push("}");
    } else if (char === "[") {
      closers.push("]");
    } else if (char === "}" || char === "]") {
      if (closers.length === 0 || closers.pop() !== char) return index;
      if (closers.length === 0) return index + 1;
    }
    index += 1;
  }
  return text.length;
}

function redactStructuredAssignments(text: string): string {
  const pattern = new RegExp(STRUCTURED_ASSIGNMENT_HEADER.source, "g");
  let out = "";
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const key = match[1];
    if (!looksLikeSecretFromConstants(key)) continue;
    const valueStart = match.index + match[0].length;
    const valueEnd = findStructuredValueEnd(text, valueStart);
    out += `${text.slice(last, match.index)}${key}${match[2]}***`;
    last = valueEnd;
    pattern.lastIndex = valueEnd;
  }
  return out + text.slice(last);
}

function redactAssignments(text: string): string {
  const pattern = new RegExp(SECRET_ASSIGNMENT_PATTERN.source, "g");
  let out = "";
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const [full, key, separator, value] = match;
    const valueStart = match.index + key.length + separator.length;
    if (looksLikeSecretFromConstants(key)) {
      out += `${text.slice(last, match.index)}${key}${separator}***`;
      last = match.index + full.length;
      continue;
    }
    // Do not let a harmless section header swallow the assignment to its
    // right: in `config: password: hunter2`, `password` is a key, not the
    // value of `config`, so it must stay in the scan.
    const quotedValue = /^\\?["']/.test(value);
    const headerValue = /[:=]$/.test(value);
    const followedBySeparator = /^[ \t]*[:=]/.test(text.slice(valueStart + value.length));
    if (!quotedValue && (headerValue || followedBySeparator)) {
      out += text.slice(last, valueStart);
      last = valueStart;
      pattern.lastIndex = valueStart;
    }
  }
  return out + text.slice(last);
}

export function redactSecretValues(text: string): string {
  let out = redactStructuredAssignments(text);
  for (const [pattern, replace] of SECRET_VALUE_PATTERNS) {
    out = out.replace(pattern, replace);
  }
  return redactAssignments(out);
}

/** Redact free text: URL credentials, secret-shaped values and assignments. */
export function redactText(text: string): string {
  return redactSecretValues(redactUrlToken(text));
}

export function redact(
  value: unknown,
  key = "",
  seen = new WeakSet<object>(),
  tainted = false,
): unknown {
  // A secret-named key taints its whole subtree, but only the scalar leaves are
  // replaced: containers keep their shape so structural fields such as
  // `secretOperations: []` stay readable while `{ secret: { value } }` still
  // hides the value. Key-based redaction used to apply only to string leaves,
  // so `{ secret: { value: "hunter2" } }` leaked.
  const isTainted = tainted || (looksLikeSecret(key) && !READABLE_METADATA_KEYS.has(key));
  if (typeof value === "string") {
    return isTainted ? "***" : redactText(value);
  }
  if (typeof value === "number") {
    return isTainted ? "***" : value;
  }
  // JSON.stringify throws on bigint, so a logged bigint (or a bigint under a
  // secret key) is emitted as a string instead of aborting the log line.
  if (typeof value === "bigint") {
    return isTainted ? "***" : value.toString();
  }
  if (value instanceof Error) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    const out = {
      name: value.name,
      message: isTainted ? "***" : redactText(value.message),
    };
    seen.delete(value);
    return out;
  }
  if (value instanceof Map) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    const out: Record<string, unknown> = {};
    let index = 0;
    for (const [entryKey, entryValue] of value) {
      const name = typeof entryKey === "string" ? entryKey : String(entryKey);
      // A Map may be keyed by the secret itself, so the emitted key is
      // redacted as free text while the original name still drives taint.
      const emitted = name === "" ? String(index) : redactText(name);
      out[emitted] = redact(entryValue, name, seen, isTainted);
      index += 1;
    }
    seen.delete(value);
    return out;
  }
  if (value instanceof Set) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    const out = [...value].map((entry, index) => redact(entry, String(index), seen, isTainted));
    seen.delete(value);
    return out;
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    const out = value.map((v, i) => redact(v, String(i), seen, isTainted));
    seen.delete(value);
    return out;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // An object can be keyed by a secret value, so the key is scanned as free
      // text; ordinary names are unchanged by the scan.
      out[redactText(k)] = redact(v, k, seen, isTainted);
    }
    seen.delete(value);
    return out;
  }
  return value;
}

export class Logger {
  private level: LogLevel;
  private json: boolean;
  private quiet: boolean;
  private out: Writable["write"];

  constructor(options: LoggerOptions = {}) {
    this.level = options.level ?? DEFAULT_LEVEL;
    this.json = options.json ?? false;
    this.quiet = options.quiet ?? false;
    this.out = options.out ?? process.stderr.write.bind(process.stderr);
  }

  child(overrides: Partial<LoggerOptions> = {}): Logger {
    return new Logger({
      level: overrides.level ?? this.level,
      json: overrides.json ?? this.json,
      quiet: overrides.quiet ?? this.quiet,
      out: overrides.out ?? this.out,
    });
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  private shouldLog(level: LogLevel): boolean {
    // --quiet silences progress output, never a fatal error: a non-zero exit
    // with no diagnostic at all is unusable.
    if (level === "error") return true;
    return !this.quiet && LEVEL_RANK[level] >= LEVEL_RANK[this.level];
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    if (!this.shouldLog(level)) return;

    const safeMeta = meta ? redact(meta) : undefined;
    // The message is user-facing free text and routinely interpolates values
    // (error strings, URLs, env values) — scan it too, not just meta.
    const safeMessage = redactText(message);

    if (this.json) {
      const line = JSON.stringify({
        level,
        message: safeMessage,
        timestamp: new Date().toISOString(),
        ...(safeMeta ? { meta: safeMeta } : {}),
      });
      this.out(`${line}\n`);
    } else {
      const prefix = `[${level.toUpperCase()}]`;
      const suffix = safeMeta ? ` ${JSON.stringify(safeMeta)}` : "";
      this.out(`${prefix} ${safeMessage}${suffix}\n`);
    }
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.write("debug", message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write("info", message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write("warn", message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write("error", message, meta);
  }
}

export const defaultLogger = new Logger();
