// @allow-long 6-imports: root composer aggregates files+env+turbo with framework/app filtering
import type { TemplateFile } from "../../shared.js";
import type { RootSecrets } from "../../root.js";
import { rootFiles as genRootFiles } from "../../root.js";
import {
  hasAddon,
  type AddonInstallerMap,
  type BillingProviderName,
  type DatabaseProvider,
} from "../../../lib/addons.js";
import { filteredEnvExample, filteredEnvLocal } from "./utils.js";
import { filteredEnvLocalPublic, stripClientAnalyticsEnv } from "../../shared/env/index.js";
import type { FrameworkName, AppName } from "../../../lib/addons.js";

type Runtime = "node" | "bun";
type GenerateCtx = { dryRun?: boolean };

export function rootComposerFiles(
  projectName: string,
  secrets: RootSecrets,
  ctx: GenerateCtx,
  runtime: Runtime,
  selectedBilling: BillingProviderName[],
  addonMap?: AddonInstallerMap,
  database: "postgres" | "convex" | "none" | string = "postgres",
  framework?: FrameworkName,
  apps?: AppName[],
  deploy: string = "none",
  hasEmail = true,
): TemplateFile[] {
  const effectiveDb = (database ?? "postgres") as DatabaseProvider;
  const effectiveFramework = framework ?? "nextjs";
  const effectiveApps = apps ?? (["web"] as AppName[]);
  const profile = {
    mode: "monorepo" as const,
    database: effectiveDb,
    framework: effectiveFramework,
    apps: effectiveApps,
    messaging: addonMap ? hasAddon(addonMap, "messaging") : false,
    jobs: addonMap ? hasAddon(addonMap, "jobs") : false,
    storage: addonMap ? hasAddon(addonMap, "storage") : false,
    notifications: addonMap ? hasAddon(addonMap, "notifications") : false,
    cache: addonMap ? hasAddon(addonMap, "cache") : false,
    billing: selectedBilling,
    email: hasEmail,
    api: addonMap ? hasAddon(addonMap, "api") : true,
    auth: addonMap ? hasAddon(addonMap, "auth") : true,
    pdf: addonMap ? hasAddon(addonMap, "pdf") : false,
    agent: addonMap ? hasAddon(addonMap, "agent") : false,
  };
  // Only emit the public env prefix and capability guidance the project
  // actually selects. Each app's .env.local gets its own audience so a
  // web+mobile project never hands the web file EXPO_PUBLIC_ keys or the
  // mobile file NEXT_PUBLIC_ keys.
  const capabilities = {
    transport: profile.api,
    auth: profile.auth,
    billing: { providers: selectedBilling },
    messaging: profile.messaging,
    email: profile.email,
    storage: profile.storage,
    cache: profile.cache,
    analytics: addonMap ? hasAddon(addonMap, "analytics") : true,
    featureFlags: addonMap ? hasAddon(addonMap, "featureFlags") : true,
    agent: profile.agent,
    notifications: profile.notifications,
    jobs: profile.jobs,
  };
  const baseAudience = {
    framework: effectiveFramework,
    hasHarness: profile.agent,
    capabilities,
    database: effectiveDb,
  };
  const audience = {
    ...baseAudience,
    hasWeb: effectiveApps.includes("web" as AppName),
    hasMobile: effectiveApps.includes("mobile" as AppName),
    hasDesktop: effectiveApps.includes("desktop" as AppName),
  };
  const webAudience = {
    ...baseAudience,
    hasWeb: true,
    hasMobile: false,
    hasDesktop: false,
  };
  const mobileAudience = {
    ...baseAudience,
    hasWeb: false,
    hasMobile: true,
    hasDesktop: false,
  };
  const raw = genRootFiles(
    projectName,
    secrets,
    { dryRun: Boolean(ctx.dryRun) },
    runtime,
    addonMap as AddonInstallerMap,
    deploy as unknown as import("../../../lib/addons.js").DeployTarget,
    { ...profile, environmentCapabilities: capabilities },
  );
  const filteredExample = filteredEnvExample(
    projectName,
    secrets,
    selectedBilling,
    hasEmail,
    runtime,
    effectiveDb,
    audience,
  );
  const filteredLocal = filteredEnvLocal(
    projectName,
    secrets,
    selectedBilling,
    runtime,
    effectiveDb,
    audience,
    hasEmail,
  );
  // App-local env files carry only that app's public values. Server secrets
  // stay in the root .env.local (loaded by the root scripts and inherited by
  // child processes). Cloudflare is the exception: its Worker wrapper requires
  // the root and apps/web .dev.vars maps to be identical, so the web mirror is
  // an exact copy of the root environment.
  const cloudflare = deploy === "cloudflare";
  const webEnvLocal = cloudflare
    ? filteredLocal
    : filteredEnvLocalPublic(
        projectName,
        secrets,
        selectedBilling,
        runtime,
        "monorepo",
        effectiveDb,
        webAudience,
      );
  const mobileEnvLocal = filteredEnvLocalPublic(
    projectName,
    secrets,
    selectedBilling,
    runtime,
    "monorepo",
    effectiveDb,
    mobileAudience,
  );
  // The legacy renderer strips client analytics from root/web after composition
  // but never touched apps/mobile. Strip every audience here so all env files
  // agree; the later pass is then a no-op.
  const analyticsSelected = capabilities.analytics === true;
  const finalizeEnv = (entry: TemplateFile): TemplateFile =>
    analyticsSelected ? entry : { ...entry, content: stripClientAnalyticsEnv(entry.content) };
  return raw.map((f: TemplateFile) => {
    if (f.path === ".env.example") return finalizeEnv(filteredExample);
    if (f.path === ".env.local") return finalizeEnv(filteredLocal);
    if (f.path === "apps/web/.env.local") {
      return finalizeEnv({ ...webEnvLocal, path: "apps/web/.env.local" });
    }
    if (f.path === "apps/mobile/.env.local") {
      return finalizeEnv({ ...mobileEnvLocal, path: "apps/mobile/.env.local" });
    }
    return f;
  });
}
