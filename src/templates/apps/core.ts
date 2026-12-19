/**
 * oRPC contract-first, single port 3000, webhooks via Next.js routes raw Buffer
 * Deduplicated via fragments/css (OKLCH tokens) + fragments/core (security headers)
 */
import { codeScripts, file, packageJson, type TemplateFile } from "../shared.js";
import * as v from "../versions.js";
import type { AddonInstallerMap, BillingProviderName } from "../../lib/addons.js";
import { BILLING_PROVIDERS, hasAddon, isAddonInstallerMap } from "../../lib/addons.js";
import { globalCssContent } from "./fragments/css.js";
import {
  cacheComponentsConfigBlock,
  nextConfigHeadersFunction,
  postcssConfigContent,
  posthogRewritesBlock,
} from "./fragments/core.js";
import { transpilePackagesBlock } from "./fragments/core/security.js";
import { webUiFiles } from "./fragments/web-ui/index.js";
import { webLibFiles } from "./fragments/web-lib.js";
import { webhookRuntimeDeps } from "./fragments/webhook-deps.js";
import { customNextServerCommand, nextRuntimeCommand } from "../root/next-server-runtime.js";
import { nextMemoryExperimentalConfig } from "../tooling/next-memory.js";
import { nextServerExternalPackagesBlock, type NextConfigOptions } from "../tooling/next-config.js";

type FeatureInput =
  | boolean
  | AddonInstallerMap
  | Record<string, { inUse: boolean }>
  | BillingProviderName[];
type InUseRecord = Record<string, { inUse?: boolean }>;

function resolveHasFeature(input: FeatureInput = false, feature: string): boolean {
  if (typeof input === "boolean") return input;
  if (Array.isArray(input)) return false;
  const record = input as InUseRecord;
  return Boolean(record[feature]?.inUse);
}

function resolveHasHarness(input: FeatureInput = false): boolean {
  return resolveHasFeature(input, "agent");
}

function resolveHasI18n(input: FeatureInput = false): boolean {
  return resolveHasFeature(input, "i18n");
}

function nextCustomServerDevCommand(runtime: "node" | "bun"): string {
  return customNextServerCommand(runtime, "dev", "../..");
}

function resolveAddonMap(
  hasHarnessInput: FeatureInput = false,
  explicit?: AddonInstallerMap | Record<string, { inUse?: boolean }>,
): AddonInstallerMap | undefined {
  if (isAddonInstallerMap(explicit)) return explicit;
  if (isAddonInstallerMap(hasHarnessInput)) return hasHarnessInput;
  return undefined;
}

export function coreFiles(
  runtime: "node" | "bun" = "bun",
  hasHarnessInput: FeatureInput = false,
  hasI18nInput: FeatureInput = false,
  addonMapExplicit?: AddonInstallerMap | Record<string, { inUse?: boolean }>,
): TemplateFile[] {
  const hasHarness = resolveHasHarness(hasHarnessInput);
  const hasI18n = resolveHasI18n(hasI18nInput ?? hasHarnessInput);
  const effectiveHasI18n =
    typeof hasHarnessInput !== "boolean" ? resolveHasI18n(hasHarnessInput) : hasI18n;
  const addonMap = resolveAddonMap(hasHarnessInput, addonMapExplicit);
  const hasEmail = addonMap ? hasAddon(addonMap, "email") : true;
  const hasPdf = addonMap ? hasAddon(addonMap, "pdf") : false;
  const hasCloudflare = addonMap ? hasAddon(addonMap, "cloudflare") : false;
  const hasConvex = addonMap ? hasAddon(addonMap, "convex") : false;
  const hasAnalytics = addonMap ? hasAddon(addonMap, "analytics") : true;
  const hasApi = addonMap ? hasAddon(addonMap, "api") : true;
  const hasAuth = addonMap ? hasAddon(addonMap, "auth") : true;
  const billingProviders = addonMap
    ? BILLING_PROVIDERS.filter((provider) => hasAddon(addonMap, provider))
    : [];
  // Without an addon map (direct template calls) retain the complete V1 list.
  const hasBilling = addonMap ? billingProviders.length > 0 : true;
  return [
    webPackage(runtime, hasHarness, effectiveHasI18n, addonMap, hasEmail),
    nextConfig({
      hasHarness,
      hasI18n: effectiveHasI18n,
      hasPdf,
      hasCloudflare,
      hasConvex,
      hasAnalytics,
      hasApi,
      hasAuth,
      hasBilling,
      hasEmail,
      billingProviders,
    }),
    postcssConfig(),
    globalCss(runtime, hasHarness),
    ...webUiFiles(),
    ...webLibFiles("apps/web/src", "nextjs"),
  ];
}

function webPackage(
  runtime: "node" | "bun",
  hasHarness = false,
  hasI18n = false,
  addonMap?: AddonInstallerMap,
  hasEmail = true,
): TemplateFile {
  const hasAuth = addonMap ? hasAddon(addonMap, "auth") : true;
  const hasWebSocketMessaging = Boolean(
    addonMap && hasAddon(addonMap, "messaging") && !hasAddon(addonMap, "convex"),
  );
  const hasCloudflare = Boolean(addonMap && hasAddon(addonMap, "cloudflare"));
  const hasPdf = Boolean(addonMap && hasAddon(addonMap, "pdf"));
  const directDevelopmentCommand = hasWebSocketMessaging
    ? nextCustomServerDevCommand(runtime)
    : nextRuntimeCommand(runtime, "dev", hasPdf, hasCloudflare);
  return file(
    "apps/web/package.json",
    packageJson({
      name: "web",
      packageManager: `bun@${v.runtime.bun}`,
      ...(hasHarness ? { engines: { node: v.runtime.node } } : {}),
      scripts: {
        // The stock Next dev server cannot accept the generated oRPC websocket
        // upgrade. Keep the ordinary `bun run dev` path on the same custom
        // server used in production whenever Postgres messaging is selected.
        dev: hasCloudflare
          ? "bun --env-file=.dev.vars scripts/cloudflare.mjs dev"
          : hasHarness
            ? "bun scripts/start-development.mjs"
            : directDevelopmentCommand,
        ...(hasHarness
          ? {
              "dev:web": directDevelopmentCommand,
              "harness:dev": "node ../../scripts/harness-dev.mjs",
            }
          : {}),
        // A Worker build must always pass through the generated environment
        // isolation, dry-run packaging, and secret scanner. OpenNext receives
        // its raw Next command from open-next.config.ts to avoid recursion.
        build: hasCloudflare
          ? "bun scripts/cloudflare.mjs build"
          : hasWebSocketMessaging
            ? `bun run build:server && ${nextRuntimeCommand(runtime, "build", hasPdf)}`
            : nextRuntimeCommand(runtime, "build", hasPdf),
        ...(hasWebSocketMessaging
          ? { "build:server": customNextServerCommand(runtime, "build", "../..") }
          : {}),
        start: hasCloudflare ? "bun run preview" : nextRuntimeCommand(runtime, "start", hasPdf),
        ...(hasCloudflare
          ? {
              // OpenNext invokes this only from inside cloudflare.mjs after the
              // wrapper has isolated the build environment.
              "build:framework": nextRuntimeCommand(runtime, "build", false, true),
              "build:worker": "bun scripts/cloudflare.mjs build",
              preview: "bun --env-file=.dev.vars scripts/cloudflare.mjs preview",
              deploy: "bun scripts/cloudflare.mjs deploy",
              upload: "bun scripts/cloudflare.mjs upload",
              "cloudflare:dry-run": "bun scripts/cloudflare.mjs dry-run",
              "cf-typegen":
                "bun x --no-install wrangler types --env-interface CloudflareEnv ./cloudflare-env.d.ts",
            }
          : {}),
        ...codeScripts({
          // Package management and tests stay on Bun for both execution runtimes.
          // Scope unit discovery so Playwright e2e specs are never run by bun:test.
          test: "bun test tests",
          e2e: true,
        }),
      },
      dependencies: {
        "@base-ui/react": `^${v.ui["@base-ui/react"]}`,
        "@orpc/client": `^${v.orpc["@orpc/client"]}`,
        "@orpc/react-query": `^${v.orpc["@orpc/react-query"]}`,
        "@orpc/server": `^${v.orpc["@orpc/server"]}`,
        "@orpc/openapi": `^${v.orpc["@orpc/openapi"]}`,
        "@repo/analytics": "workspace:*",
        "@repo/api": "workspace:*",
        ...(hasAuth ? { "@repo/auth": "workspace:*" } : {}),
        "@repo/billing": "workspace:*",
        "@repo/config": "workspace:*",
        "@repo/contracts": "workspace:*",
        "@repo/database": "workspace:*",
        ...(hasEmail ? { "@repo/email": "workspace:*" } : {}),
        "@repo/kernel": "workspace:*",
        "@repo/modules": "workspace:*",
        "@repo/observability": "workspace:*",
        ...(addonMap && hasAddon(addonMap, "pdf") ? { "@repo/pdf": "workspace:*" } : {}),
        "@repo/services": "workspace:*",
        "@repo/ui": "workspace:*",
        "@repo/workflows": "workspace:*",
        "@tanstack/react-form": `^${v.tanstack["@tanstack/react-form"]}`,
        "@tanstack/react-query": `^${v.tanstack["@tanstack/react-query"]}`,
        ...(hasAuth ? { "better-auth": `^${v.auth["better-auth"]}` } : {}),
        "class-variance-authority": `^${v.ui["class-variance-authority"]}`,
        clsx: `^${v.ui.clsx}`,
        sonner: `^${v.ui.sonner}`,
        recharts: `^${v.ui.recharts}`,
        "react-is": `^${v.ui["react-is"]}`,
        "tailwind-merge": `^${v.ui["tailwind-merge"]}`,
        "tw-animate-css": `^${v.uniwind["tw-animate-css"]}`,
        "next-themes": `^${v.ui["next-themes"]}`,
        "lucide-react": `^${v.ui["lucide-react"]}`,
        motion: `^${v.motion.motion}`,
        gsap: `^${v.motion.gsap}`,
        "@gsap/react": `^${v.motion["@gsap/react"]}`,
        "server-only": `^${v.runtime["server-only"]}`,
        ...(addonMap && hasAddon(addonMap, "pdf")
          ? {
              "@react-pdf/renderer": `^${v.pdf["@react-pdf/renderer"]}`,
              "dejavu-fonts-ttf": `^${v.pdf["dejavu-fonts-ttf"]}`,
              pdfkit: `^${v.pdf.pdfkit}`,
            }
          : {}),
        ...(hasHarness
          ? {
              eve: `^${v.eve.eve}`,
              streamdown: `^${v.eve.streamdown}`,
              "@streamdown/code": `^${v.eve["@streamdown/code"]}`,
            }
          : {}),
        ...(hasI18n ? { "next-intl": `^${v.i18n["next-intl"]}` } : {}),
        ...(addonMap && hasAddon(addonMap, "convex")
          ? {
              convex: `^${v.convex.convex}`,
              ...(hasAuth
                ? { "@convex-dev/better-auth": `^${v.convex["@convex-dev/better-auth"]}` }
                : {}),
            }
          : {}),
        // Messaging (postgres) needs WS runtime for apps/web/server.ts (Bun.serve + ws) + crossws for tanstack compat
        ...(addonMap && hasAddon(addonMap, "messaging") && !hasAddon(addonMap, "convex")
          ? {
              "@repo/realtime": "workspace:*",
              "@repo/storage": "workspace:*",
              "drizzle-orm": `^${v.database["drizzle-orm"]}`,
              ws: `^${v.realtime.ws}`,
              crossws: `^${v.realtime.crossws}`,
            }
          : {}),
        // apps/web hosts the webhook routes, so it imports the provider SDKs and
        // (on drizzle) `eq` from drizzle-orm directly. These must be declared here,
        // not merely hoisted from @repo/billing.
        ...webhookRuntimeDeps(addonMap),
        next: `^${v.nextStack.next}`,
        react: `^${v.nextStack.react}`,
        "react-dom": `^${v.nextStack["react-dom"]}`,
        zod: `^${v.validation.zod}`,
      },
      devDependencies: {
        // apps/web tsconfig lists types: ["bun-types", ...] — declare it or TS2688.
        "bun-types": `^${v.runtime.bun}`,
        "@playwright/test": `^${v.testing.playwright}`,
        oxfmt: `^${v.tooling.oxfmt}`,
        oxlint: `^${v.tooling.oxlint}`,
        "@repo/typescript-config": "workspace:*",
        "@types/node": `^${v.runtime["@types/node"]}`,
        "@types/react": `^${v.nextStack["@types/react"]}`,
        "@types/react-dom": `^${v.nextStack["@types/react-dom"]}`,
        "@types/react-is": `^${v.ui["@types/react-is"]}`,
        ...(addonMap && hasAddon(addonMap, "messaging")
          ? { "@types/ws": `^${v.realtime["@types/ws"]}` }
          : {}),
        "@tailwindcss/postcss": `^${v.styling["@tailwindcss/postcss"]}`,
        postcss: `^${v.styling.postcss}`,
        tailwindcss: `^${v.styling.tailwindcss}`,
        // Next 16.3 uses the project-local native tsc CLI by default.
        typescript: `^${v.typescript.typescript}`,
        ...(hasCloudflare
          ? {
              "@opennextjs/cloudflare": `^${v.cloudflare["@opennextjs/cloudflare"]}`,
              dotenv: `^${v.cloudflare.dotenv}`,
              wrangler: `^${v.cloudflare.wrangler}`,
            }
          : {}),
      },
    }),
  );
}

function nextConfig({
  hasHarness = false,
  hasI18n = false,
  hasPdf = false,
  hasCloudflare = false,
  hasConvex = false,
  billingProviders = [],
  hasAnalytics = true,
  hasApi = true,
  hasAuth = true,
  hasBilling = true,
  hasEmail = true,
}: NextConfigOptions & {
  hasAnalytics?: boolean;
  hasApi?: boolean;
  hasAuth?: boolean;
  hasBilling?: boolean;
  hasEmail?: boolean;
} = {}): TemplateFile {
  const hasPaddle = billingProviders.includes("paddle");
  const baseHeaders = nextConfigHeadersFunction(hasConvex, hasPaddle, hasAnalytics);
  const transpile = transpilePackagesBlock({
    analytics: hasAnalytics,
    api: hasApi,
    auth: hasAuth,
    billing: hasBilling,
    email: hasEmail,
  });
  const rewritesBlock = hasAnalytics ? posthogRewritesBlock() : "";
  const serverPackagesBlock = nextServerExternalPackagesBlock(billingProviders, hasCloudflare);
  const imagesBlock = `  images: {
    remotePatterns: [],
  },`;
  const pdfTracingBlock = hasPdf
    ? `  outputFileTracingIncludes: {
    "/api/pdf": [
      "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf",
      "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf",
      "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSerif.ttf",
      "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSerif-Bold.ttf",
    ],
  },`
    : "";
  if (hasHarness && hasI18n) {
    return file(
      "apps/web/next.config.ts",
      `${hasCloudflare ? 'import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n' : ""}import type { NextConfig } from "next";
import { withEve, type EveNextConfigFunction } from "eve/next";
import createNextIntlPlugin from "next-intl/plugin";

${hasCloudflare ? 'if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();\n\n' : ""}
const config: NextConfig = {
${cacheComponentsConfigBlock(hasCloudflare)}
${nextMemoryExperimentalConfig()}
${serverPackagesBlock}
  reactStrictMode: true,
  poweredByHeader: false,
${baseHeaders}
${imagesBlock}
${pdfTracingBlock}
${rewritesBlock}
${transpile}
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const withEveConfig = withEve(withNextIntl(config), {
  eveRoot: "../harness",
});

// Agent returns a Next config function, so resolve it before normalizing fields.
const nextConfig: EveNextConfigFunction<NextConfig> = async (phase, context) => {
  const resolved = await withEveConfig(phase, context);
  const experimental = resolved.experimental;
  if (!experimental || !Reflect.has(experimental, "turbo")) return resolved;
  const normalizedExperimental = { ...experimental };
  Reflect.deleteProperty(normalizedExperimental, "turbo");
  return { ...resolved, experimental: normalizedExperimental };
};

export default nextConfig;
`,
    );
  }
  if (hasHarness) {
    return file(
      "apps/web/next.config.ts",
      `${hasCloudflare ? 'import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n' : ""}import type { NextConfig } from "next";
import { withEve, type EveNextConfigFunction } from "eve/next";

${hasCloudflare ? 'if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();\n\n' : ""}
const config: NextConfig = {
${cacheComponentsConfigBlock(hasCloudflare)}
${nextMemoryExperimentalConfig()}
${serverPackagesBlock}
  reactStrictMode: true,
  poweredByHeader: false,
${baseHeaders}
${imagesBlock}
${pdfTracingBlock}
${rewritesBlock}
${transpile}
};

const withEveConfig = withEve(config, {
  eveRoot: "../harness",
});

// Agent returns a Next config function, so resolve it before normalizing fields.
const nextConfig: EveNextConfigFunction<NextConfig> = async (phase, context) => {
  const resolved = await withEveConfig(phase, context);
  const experimental = resolved.experimental;
  if (!experimental || !Reflect.has(experimental, "turbo")) return resolved;
  const normalizedExperimental = { ...experimental };
  Reflect.deleteProperty(normalizedExperimental, "turbo");
  return { ...resolved, experimental: normalizedExperimental };
};

export default nextConfig;
`,
    );
  }
  if (hasI18n) {
    return file(
      "apps/web/next.config.ts",
      `${hasCloudflare ? 'import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n' : ""}import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

${hasCloudflare ? 'if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();\n\n' : ""}
const config: NextConfig = {
${cacheComponentsConfigBlock(hasCloudflare)}
${nextMemoryExperimentalConfig()}
${serverPackagesBlock}
  reactStrictMode: true,
  poweredByHeader: false,
${baseHeaders}
${imagesBlock}
${pdfTracingBlock}
${rewritesBlock}
${transpile}
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(config);
`,
    );
  }
  return file(
    "apps/web/next.config.ts",
    `${hasCloudflare ? 'import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n' : ""}import type { NextConfig } from "next";

${hasCloudflare ? 'if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();\n\n' : ""}
const config: NextConfig = {
${cacheComponentsConfigBlock(hasCloudflare)}
${nextMemoryExperimentalConfig()}
${serverPackagesBlock}
  reactStrictMode: true,
  poweredByHeader: false,
${baseHeaders}
${imagesBlock}
${pdfTracingBlock}
${rewritesBlock}
${transpile}
};

export default config;
`,
  );
}

function postcssConfig(): TemplateFile {
  return file("apps/web/postcss.config.mjs", postcssConfigContent());
}

function globalCss(_runtime: "node" | "bun", hasHarness = false): TemplateFile {
  return file(
    "apps/web/src/app/globals.css",
    globalCssContent(hasHarness ? "../../../../node_modules" : undefined),
  );
}
