import { file, type TemplateFile } from "../../../shared.js";
import type { AddonInstallerMap } from "../../../../lib/addons.js";
import { hasAddon } from "../../../../lib/addons.js";
import { audienceCapabilities, capabilitySelected } from "../../../shared/env/core.js";
import {
  configSafeIndexContent,
  desktopMainEnvContent,
  expoPublicEnvContent,
  nextPublicEnvContent,
  serverRuntimeContent,
  serverSchemaContent,
  vitePublicEnvContent,
  type ConfigDatabase,
} from "../../../packages/config.js";

function addonEnabled(
  map: AddonInstallerMap | Record<string, { inUse?: boolean }> | undefined,
  key: string,
): boolean {
  if (!map) return false;
  try {
    return hasAddon(map as AddonInstallerMap, key);
  } catch {
    return Boolean((map as Record<string, { inUse?: boolean }>)[key]?.inUse);
  }
}

function databaseFromMap(
  map?: AddonInstallerMap | Record<string, { inUse?: boolean }>,
): ConfigDatabase {
  if (addonEnabled(map, "convex")) return "convex";
  if (addonEnabled(map, "database:none")) return "none";
  return "postgres";
}

export type SingleEnvFramework = "nextjs" | "tanstack-start" | "expo" | "desktop";

/** Compatibility helper for callers that need only the common server runtime. */
export function singleEnvContent(
  isConvex = false,
  _framework: SingleEnvFramework = "nextjs",
  hasEmail = true,
  hasCache = false,
  hasNotifications = false,
  hasHarness = false,
): string {
  return serverRuntimeContent({
    database: isConvex ? "convex" : "postgres",
    hasEmail,
    hasCache,
    hasNotifications,
    hasHarness,
  });
}

function envIndexContent(entrypoints: readonly string[]): string {
  const selected = new Set(entrypoints);
  return (
    configSafeIndexContent()
      .split("\n")
      .map((line) => {
        if (line.startsWith("export const CONFIG_ENTRYPOINTS")) {
          return `export const CONFIG_ENTRYPOINTS = [${entrypoints.map((entry) => `"${entry}"`).join(", ")}] as const;`;
        }
        const exported = /^export type \{ .* \} from "\.\/([^"]+)\.js";$/.exec(line);
        if (exported && !selected.has(exported[1])) return "";
        return line;
      })
      .filter(Boolean)
      .join("\n") + "\n"
  );
}

/** Emit isolated server, public-client, and Electron-main env modules in flat/single mode. */
export function singleEnvFiles(
  addonMap?: AddonInstallerMap | Record<string, { inUse?: boolean }>,
  framework: SingleEnvFramework = "nextjs",
  hasEmail = true,
): TemplateFile[] {
  const database = databaseFromMap(addonMap);
  const hasCache = addonEnabled(addonMap, "cache");
  const hasNotifications = addonEnabled(addonMap, "notifications");
  const hasHarness = addonEnabled(addonMap, "agent");
  const isConvex = database === "convex";
  // Mirror the .env emitters: BETTER_AUTH_SECRET belongs to auth or feature
  // flags, while BETTER_AUTH_URL belongs to auth alone.
  const envAudience = { capabilities: audienceCapabilities(addonMap) };
  const options = {
    database,
    hasEmail,
    hasCache,
    hasNotifications,
    hasHarness,
    hasAuth: capabilitySelected(envAudience, "auth"),
    hasFeatureFlags: capabilitySelected(envAudience, "featureFlags"),
  } as const;
  // Only emit the public runtime each selected app actually consumes. A
  // Next-only app used to receive vite.ts (which dereferences import.meta.env
  // at module scope) and expo.ts even though nothing could import them.
  const hasWeb = framework === "nextjs" || framework === "tanstack-start";
  const hasMobile = framework === "expo" || addonEnabled(addonMap, "mobile");
  const hasDesktop = framework === "desktop" || addonEnabled(addonMap, "desktop");
  const entries = new Map<string, TemplateFile>();
  const add = (name: string, content: string) => {
    entries.set(name, file(`src/lib/env/${name}.ts`, content));
  };
  add("server-schema", serverSchemaContent(options));
  add("server", serverRuntimeContent(options));
  const entrypoints: string[] = ["server"];
  if (hasWeb) {
    if (framework === "tanstack-start") {
      add("vite", vitePublicEnvContent(isConvex));
      entrypoints.push("vite");
    } else {
      add("next", nextPublicEnvContent(isConvex));
      entrypoints.push("next");
    }
  }
  if (hasMobile) {
    add("expo", expoPublicEnvContent(isConvex));
    entrypoints.push("expo");
  }
  if (hasDesktop) {
    add("vite", vitePublicEnvContent(isConvex));
    add("desktop-main", desktopMainEnvContent());
    if (!entrypoints.includes("vite")) entrypoints.push("vite");
    entrypoints.push("desktop-main");
  }
  add("index", envIndexContent(entrypoints));
  return [...entries.values()];
}
