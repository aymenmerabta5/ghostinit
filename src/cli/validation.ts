import {
  ExitCode,
  ValidationError,
  exitCodeName,
  type ExitCode as ExitCodeType,
} from "../lib/errors.js";
import { envelope, printJson } from "../lib/json.js";
import type { Logger } from "../lib/logger.js";
import { COMMANDS } from "./registry.js";
import {
  CLI_OPTION_NAMES,
  COMMAND_NAMES,
  COMMAND_SPECS,
  isOptionApplicable,
  type CliOptionName,
  type CommandName,
} from "./spec.js";

export function levenshteinDistance(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let s = a;
  let t = b;
  let n = s.length;
  let m = t.length;
  if (n < m) {
    [s, t] = [t, s];
    [n, m] = [m, n];
  }

  let prev = Array.from<number>({ length: m + 1 });
  let cur = Array.from<number>({ length: m + 1 });

  for (let j = 0; j <= m; j++) prev[j] = j;

  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    const ca = s.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const cb = t.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      const del = prev[j] + 1;
      const ins = cur[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      let best = del < ins ? del : ins;
      if (sub < best) best = sub;
      cur[j] = best;
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }

  return prev[m];
}

/**
 * Optimal-string-alignment distance: Levenshtein plus adjacent transpositions
 * at unit cost. Plain Levenshtein scores a transposition (`hepl` -> `help`) as
 * two edits, which the short-command ratio filter then discards entirely.
 */
function editDistanceWithTranspositions(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = d[i] as number[];
      const prevRow = d[i - 1] as number[];
      row[j] = Math.min(
        (prevRow[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (prevRow[j - 1] as number) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        const transposed = ((d[i - 2] as number[])[j - 2] as number) + 1;
        row[j] = Math.min(row[j] as number, transposed);
      }
    }
  }
  return (d[a.length] as number[])[b.length] as number;
}

export function findClosestCommand(input: string): string | undefined {
  let best: string | undefined;
  let bestDist = Infinity;
  for (const cmd of COMMANDS) {
    const dist = editDistanceWithTranspositions(input, cmd);
    const maxLen = Math.max(input.length, cmd.length);
    if (maxLen === 0) continue;
    const ratio = dist / maxLen;
    if (ratio > 0.4) continue;

    let threshold: number;
    if (input.length <= 2) threshold = 1;
    else if (input.length < 4) threshold = 2;
    else threshold = 3;

    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      best = cmd;
    }
  }
  return best;
}

export function getString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function getStringArray(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
    return value as string[];
  }
  if (typeof value === "string") return [value];
  return undefined;
}

export function getBoolean(value: unknown, defaultValue = false): boolean {
  return typeof value === "boolean" ? value : defaultValue;
}

export function validateRuntime(raw: unknown): "node" | "bun" {
  if (raw === undefined) return "bun";
  if (raw === "node" || raw === "bun") return raw;
  throw new ValidationError(`Invalid --runtime value: ${String(raw)}. Allowed: node, bun`);
}

export function validateKind(raw: unknown): "command" | "query" | undefined {
  if (raw === undefined) return undefined;
  if (raw === "command" || raw === "query") return raw;
  throw new ValidationError(`Invalid --kind value: ${String(raw)}. Allowed: command, query`);
}

/**
 * Normalize a command label before it reaches an envelope. An empty positional
 * (`ghostinit "" --json`) or a missing command must never produce
 * `meta.command: ""`, which violates the envelope schema's minLength.
 */
export function normalizeCommandLabel(command: string | undefined): string {
  // Preserve non-blank labels byte-for-byte: command matching must not start
  // accepting padded names just because an envelope needs a non-empty value.
  return command !== undefined && command.trim().length > 0 ? command : "unknown";
}

export function getProvidedCliOptions(values: Record<string, unknown>): CliOptionName[] {
  return CLI_OPTION_NAMES.filter((name) => {
    const value = values[name];
    return typeof value === "boolean" ? value : value !== undefined;
  });
}

/** Validate both option applicability and arity before any command can run. */
export function validateCommandInvocation(
  command: CommandName,
  values: Record<string, unknown>,
  positionals: string[],
): void {
  const provided = getProvidedCliOptions(values);
  const inapplicable = provided.filter((option) => !isOptionApplicable(command, option));
  if (inapplicable.length > 0) {
    // Report the real applicability of EACH rejected option. The previous
    // create/init special case claimed an option was create-only even when the
    // option is shared by many commands (e.g. `--dry-run`, `--force`).
    const messages = inapplicable.map((option) => {
      const allowed = COMMAND_NAMES.filter((candidate) => isOptionApplicable(candidate, option));
      return allowed.length > 0
        ? `--${option} can only be used with: ${allowed.join(", ")}`
        : `--${option} is not applicable to any command`;
    });
    throw new ValidationError(messages.join(". "));
  }

  // `--kind` only selects the flavor of an `add use-case` artifact. The add
  // spec cannot express subcommand-scoped options, so reject it here instead
  // of accepting and silently ignoring it for module/procedure/action.
  if (values.kind !== undefined && !(command === "add" && positionals[1] === "use-case")) {
    throw new ValidationError("--kind can only be used with: add use-case");
  }

  const args = positionals.slice(1);
  const spec = COMMAND_SPECS[command];
  if (args.length < spec.minPositionals || args.length > spec.maxPositionals) {
    const expected =
      spec.minPositionals === spec.maxPositionals
        ? String(spec.maxPositionals)
        : `${spec.minPositionals}-${spec.maxPositionals}`;
    throw new ValidationError(
      `Invalid arguments for '${command}': expected ${expected}, got ${args.length}. Usage: ghostinit ${spec.usage}`,
    );
  }

  // Add has several positional forms and therefore needs one additional row-level
  // arity check after the table's broad maximum has been applied.
  if (command === "add") {
    const [form] = args;
    const expectedByForm: Record<string, number> = {
      list: 1,
      module: 2,
      "use-case": 3,
      procedure: 3,
      action: 3,
    };
    const expected = form ? expectedByForm[form] : undefined;
    if (expected !== undefined && args.length > expected) {
      throw new ValidationError(
        `Too many arguments for 'add ${form}': expected ${expected - 1} but got ${args.length - 1}. Usage: ghostinit ${COMMAND_SPECS.add.usage}`,
      );
    }
  }
}

export function rejectInvalid(
  message: string,
  command: string,
  jsonFlag: boolean,
  logger: Logger,
  start: number,
): ExitCodeType {
  if (jsonFlag) {
    printJson(
      envelope({
        success: false,
        exitCode: ExitCode.INVALID_ARGUMENTS,
        error: { message, code: exitCodeName(ExitCode.INVALID_ARGUMENTS) },
        command: normalizeCommandLabel(String(command)),
        durationMs: start === 0 ? 0 : Date.now() - start,
      }),
    );
  } else {
    logger.error(message);
  }
  return ExitCode.INVALID_ARGUMENTS;
}
