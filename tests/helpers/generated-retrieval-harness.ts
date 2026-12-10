/**
 * Execute generated retrieval TypeScript in-process.
 *
 * Generated modules are strings, so the host suite cannot import them. This
 * harness strips import/export syntax and evaluates the module body with
 * Bun's transpiler, mirroring `generated-form-harness`. Callers pass stub
 * bindings for anything the module imports at runtime (ports, database).
 */
export function executeGeneratedModule<T = Record<string, unknown>>(
  source: string,
  exportedNames: string[],
  bindings: Record<string, unknown> = {},
): T {
  const executable = new Bun.Transpiler({ loader: "ts" }).transformSync(
    source
      .replace(/^import[^;]+;\s*/gm, "")
      .replace(/^export type \{[^}]+\}(?: from [^;]+)?;\s*/gm, "")
      .replace(/^export \{[^}]+\}(?: from [^;]+)?;\s*/gm, "")
      .replace(/^export default (?=(?:function|class)\b)/gm, "")
      .replace(/^export default \w+;\s*$/gm, "")
      .replace(/^export /gm, ""),
  );
  const factory = new Function(
    ...Object.keys(bindings),
    `${executable}\nreturn {${exportedNames.join(",")}};`,
  ) as (...args: unknown[]) => T;
  return factory(...Object.values(bindings));
}
