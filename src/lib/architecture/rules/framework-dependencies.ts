/**
 * Framework family classification shared by Domain and Application purity.
 * Domain and Application agree on the native/client runtimes that must never
 * leak into framework-neutral policy or use-case code.
 */

import { FRAMEWORK_PACKAGES } from "../constants.js";
import { getBasePackage } from "../utils.js";

export const CLIENT_FRAMEWORK_PREFIXES = [
  "expo",
  "react-native",
  "electron",
  "convex",
  "@convex-dev/",
] as const;

export function isClientFrameworkDependency(specifier: string): boolean {
  const base = getBasePackage(specifier.replace(/\\/g, "/"));
  return CLIENT_FRAMEWORK_PREFIXES.some((prefix) =>
    prefix.endsWith("/")
      ? base.startsWith(prefix)
      : base === prefix || base.startsWith(`${prefix}-`),
  );
}

export function isFrameworkDependency(specifier: string): boolean {
  const normalized = specifier.replace(/\\/g, "/");
  const base = getBasePackage(normalized);
  if (FRAMEWORK_PACKAGES.has(normalized) || FRAMEWORK_PACKAGES.has(base)) return true;
  return isClientFrameworkDependency(normalized);
}
