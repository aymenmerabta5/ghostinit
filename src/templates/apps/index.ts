import { apiFiles } from "./api.js";
import { componentFiles } from "./components.js";
import { coreFiles } from "./core.js";
import { pageFiles } from "./pages.js";
import { testFiles } from "./tests.js";
import { tanstackCoreFiles } from "./tanstack-core.js";
import { tanstackPageFiles } from "./tanstack-pages.js";
import { tanstackApiFiles } from "./tanstack-api.js";
import { tanstackComponentFiles } from "./tanstack-components.js";
import { expoCoreFiles } from "./expo-core.js";
import { expoComponentFiles } from "./expo-components.js";
import { expoPageFiles } from "./expo-pages.js";
import type { TemplateFile } from "../shared.js";
import type { AddonInstallerMap, BillingProviderName } from "../../lib/addons.js";
import { hasAddon } from "../../lib/addons.js";
import { BILLING_PROVIDERS } from "../../lib/constants.js";
import { resolveHasHarness } from "./fragments/features.js";

type HarnessAndBillingInput =
  | boolean
  | AddonInstallerMap
  | BillingProviderName[]
  | Record<string, { inUse: boolean }>;

export function appsFiles(
  runtime: "node" | "bun" = "bun",
  addonsOrHasHarness: HarnessAndBillingInput = false,
): TemplateFile[] {
  const addons =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? (addonsOrHasHarness as AddonInstallerMap)
      : undefined;
  const hasApi = addons ? hasAddon(addons, "api") : true;
  const hasAuth = addons ? hasAddon(addons, "auth") : true;
  return [
    ...coreFiles(runtime, addonsOrHasHarness),
    ...pageFiles(addonsOrHasHarness),
    // Auth without transport still needs its better-auth handler; transport
    // routes remain gated by the API capability inside apiFiles.
    ...(hasApi || hasAuth ? apiFiles(addonsOrHasHarness as AddonInstallerMap) : []),
    ...componentFiles(addonsOrHasHarness as AddonInstallerMap),
    ...testFiles(runtime, "nextjs"),
  ];
}

export function tanstackStartFiles(
  runtime: "node" | "bun" = "bun",
  addonsOrHasHarness: HarnessAndBillingInput = false,
): TemplateFile[] {
  const hasEmail =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "email")
      : true;
  const hasApi =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "api")
      : true;
  const hasAuth =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "auth")
      : true;
  const isConvex =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "convex")
      : false;
  const isPostgres =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "postgres")
      : true;
  const hasI18n =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "i18n")
      : false;
  const hasBilling =
    typeof addonsOrHasHarness === "object" && !Array.isArray(addonsOrHasHarness)
      ? hasAddon(addonsOrHasHarness as AddonInstallerMap, "billing") ||
        (["stripe", "chargily", "paddle", "polar", "manual"] as const).some((provider) =>
          hasAddon(addonsOrHasHarness as AddonInstallerMap, provider),
        )
      : true;
  const selectedBilling = Array.isArray(addonsOrHasHarness)
    ? addonsOrHasHarness
    : typeof addonsOrHasHarness === "object"
      ? BILLING_PROVIDERS.filter((provider) =>
          hasAddon(addonsOrHasHarness as AddonInstallerMap, provider),
        )
      : BILLING_PROVIDERS;
  return [
    ...tanstackCoreFiles(runtime, addonsOrHasHarness),
    ...tanstackPageFiles(
      hasEmail,
      isConvex,
      hasAuth,
      hasApi,
      isPostgres,
      hasI18n,
      hasBilling,
      selectedBilling,
      resolveHasHarness(addonsOrHasHarness),
    ),
    ...(hasApi || hasAuth ? tanstackApiFiles(addonsOrHasHarness as AddonInstallerMap) : []),
    ...tanstackComponentFiles(addonsOrHasHarness as AddonInstallerMap),
    ...testFiles(runtime, "tanstack-start"),
  ];
}

export function expoFiles(
  runtime: "node" | "bun" = "bun",
  addonsOrHasHarness: HarnessAndBillingInput = false,
): TemplateFile[] {
  return [
    ...expoCoreFiles(runtime, addonsOrHasHarness, addonsOrHasHarness),
    ...expoComponentFiles(addonsOrHasHarness),
    ...expoPageFiles(addonsOrHasHarness),
  ];
}
