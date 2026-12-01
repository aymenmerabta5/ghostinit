/**
 * Feature-flag resolution shared by the app composers.
 *
 * Callers pass either a plain boolean (legacy `hasHarness` argument) or an addon map
 * (`{ agent: { inUse: true } }`). This was duplicated verbatim in core.ts,
 * tanstack-core.ts and expo-core.ts; pages.ts had no resolver at all, which is
 * why the agent page shipped into projects that never enabled the agent capability.
 */

import type { AddonInstallerMap, BillingProviderName } from "../../../lib/addons.js";

export type FeatureInput =
  | boolean
  | AddonInstallerMap
  | Record<string, { inUse: boolean }>
  | BillingProviderName[];

type InUseRecord = Record<string, { inUse?: boolean }>;

export function resolveHasFeature(input: FeatureInput = false, feature: string): boolean {
  if (typeof input === "boolean") return input;
  if (Array.isArray(input)) return false;
  const record = input as InUseRecord;
  return Boolean(record[feature]?.inUse);
}

export function resolveHasHarness(input: FeatureInput = false): boolean {
  return resolveHasFeature(input, "agent");
}

export function resolveHasI18n(input: FeatureInput = false): boolean {
  return resolveHasFeature(input, "i18n");
}
