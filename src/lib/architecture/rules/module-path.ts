import { classificationPath } from "../utils.js";

export interface ModulePath {
  name: string;
  relativePath: string;
}

export function moduleFromPath(path: string): ModulePath | null {
  // Module directories are matched case-insensitively because the resolver can
  // reach them through differently-cased imports on Windows.
  const normalized = classificationPath(path);
  const match =
    /(?:^|\/)(?:packages\/modules\/src|src\/server\/modules)\/([a-z0-9-]+)(?:\/(.*))?$/.exec(
      normalized,
    );
  if (!match) return null;
  return { name: match[1]!, relativePath: match[2] ?? "" };
}

export function moduleFromImport(specifier: string): string | null {
  return (
    /^@(?:repo\/modules|\/server\/modules)\/([a-z0-9-]+)(?:\/|$)/.exec(
      classificationPath(specifier),
    )?.[1] ?? null
  );
}
