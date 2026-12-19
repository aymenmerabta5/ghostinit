/**
 * Next.js App Router API routes — oRPC contract-first, deduplicated via fragments/api.
 *
 * Webhook routes are NOT emitted here. src/templates/billing/webhooks/providers/*
 * is the single owner of `src/app/api/webhooks/<provider>/route.ts` for every
 * mode/framework/database corner. This file used to emit a second, thinner
 * implementation at the identical paths, which the composition step discarded
 * silently — see dedupeFiles in ../shared.ts.
 */

import { file, type TemplateFile } from "../shared.js";
import { hasAddon, type AddonInstallerMap, type BillingProviderName } from "../../lib/addons.js";
import {
  authFileContent,
  orpcFileContent,
  healthFileContent,
  nextOpenApiOperationsRouteContent,
  openapiFileContent,
} from "./fragments/api.js";

export function apiFiles(
  addons?: AddonInstallerMap | BillingProviderName[] | Record<string, { inUse: boolean }>,
): TemplateFile[] {
  const addonMap =
    addons !== undefined && !Array.isArray(addons) ? (addons as AddonInstallerMap) : undefined;
  const trustedCloudflareRuntime = hasAddon(addonMap, "cloudflare");
  // Auth owns the better-auth HTTP handler; transport routes stay API-only.
  // A project may select auth without the oRPC/OpenAPI transport.
  const hasAuth = addonMap ? hasAddon(addonMap, "auth") : true;
  const hasApi = addonMap ? hasAddon(addonMap, "api") : true;
  return [
    ...(hasAuth ? [authApiRoute(trustedCloudflareRuntime)] : []),
    ...(hasApi
      ? [orpcApiRoute(), openapiOperationsRoute(), healthApiRoute(), openapiApiRoute()]
      : []),
  ];
}

function authApiRoute(trustedCloudflareRuntime: boolean): TemplateFile {
  return file(
    "apps/web/src/app/api/auth/[...all]/route.ts",
    authFileContent("next", trustedCloudflareRuntime),
  );
}

function orpcApiRoute(): TemplateFile {
  return file("apps/web/src/app/api/rpc/[...path]/route.ts", orpcFileContent("next"));
}

function openapiOperationsRoute(): TemplateFile {
  return file(
    "apps/web/src/app/api/[...path]/route.ts",
    nextOpenApiOperationsRouteContent("@repo/api"),
  );
}

function healthApiRoute(): TemplateFile {
  return file("apps/web/src/app/api/health/route.ts", healthFileContent("next"));
}

function openapiApiRoute(): TemplateFile {
  return file("apps/web/src/app/api/openapi/route.ts", openapiFileContent("next"));
}
