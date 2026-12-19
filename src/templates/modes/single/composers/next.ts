import { uiUtilsContent } from "../../../ui/utils.js";
import { file, type TemplateFile } from "../../../shared.js";
import { transactionalAccountDeletionFile } from "../../../auth-deletion.js";
import { singleWebUiFiles } from "../../../apps/fragments/web-ui/index.js";
import { webLibFiles } from "../../../apps/fragments/web-lib.js";
import {
  type BillingProviderName,
  type AddonInstallerMap,
  type DeployTarget,
  hasAddon,
} from "../../../../lib/addons.js";
import type { RootSecrets } from "../../../root.js";
import { servicesFiles } from "../../../services.js";
import { billingFiles } from "../../../billing-generator.js";
import { emailFiles } from "../../../email.js";
import { analyticsFiles } from "../../../analytics.js";
import { i18nFiles } from "../../../i18n.js";
import { surfaceTranslationFiles } from "../../../i18n/surface.js";
import { emailFlowPageContent } from "../../../apps/fragments/recovery/index.js";
import { globalErrorFileContent, systemFeatureFiles } from "../../../apps/fragments/layout.js";
import {
  profileFeatureFiles,
  nextProfilePageContent,
} from "../../../apps/fragments/profile/index.js";
import { nextRouteLoadingFiles } from "../../../apps/fragments/system/route-loading.js";

import { singlePackageJson } from "../package.js";
import { filteredEnvExample, filteredEnvLocal } from "../config.js";
import { audienceCapabilities } from "../../../shared/env/index.js";
import { singleEnvFiles } from "../fragments/env.js";
import { singleNextConfigContent } from "../core/next-config.js";
import { singleGlobalsCss, singlePostCss } from "../core/css.js";
import { singleTsConfigContent } from "../core/next-config.js";
import {
  singleLayout,
  singleNotFoundPage,
  singleErrorPage,
  singleLoadingPage,
} from "../core/layout.js";
import {
  serverDbIndexSingle,
  serverDbIndexSingleConvex,
  serverDbIndexSingleNone,
  serverDbAuthSchemaStub,
  serverDbEmptySchema,
  serverDrizzleConfigSingle,
  serverObservabilitySingle,
} from "../server/db.js";
import {
  authClientSingle,
  authClientSingleConvex,
  serverAuthSingle,
  serverAuthSingleConvex,
} from "../server/auth.js";
import { convexDatabaseFiles } from "../../../database/convex.js";
import { singleKernelTypesContent } from "../fragments/kernel.js";
import {
  singleMarketingClosingContent,
  singleMarketingFeaturesContent,
  singleMarketingHeroContent,
  singleMarketingPage,
} from "../pages/marketing.js";
import {
  forgotPasswordPageSingle,
  resetPasswordPageSingle,
  signInPageSingle,
  signUpPageSingle,
} from "../pages/auth.js";
import { authFeatureFiles } from "../../../apps/fragments/auth/feature.js";
import { singleTwoFactorPageContent, singleAgentPageContent } from "../pages/two-factor.js";
import { dashboardPageSingle, singleDashboardFeatureFilesNext } from "../pages/dashboard.js";
import { settingsLayoutSingle, settingsPageSingleContent } from "../pages/settings.js";
import { webSettingsFeatureFiles } from "../../../apps/fragments/settings/feature.js";
import { identityPureClientFiles } from "../../../apps/fragments/auth/client-validation.js";
import { singleNextAdminFeatureFiles } from "../pages/admin.js";
import { webIdentityWorkspaceFiles } from "../../../apps/fragments/identity-workspace/index.js";
import { settingsActionsContent } from "../../../apps/fragments/settings/actions.js";
import { themeProviderSingleContent, themeToggleSingleContent } from "../components/theme.js";
import { workspaceShellFiles } from "../../../apps/fragments/header.js";
import { providersSingleContent, providersSingleContentConvex } from "../components/providers.js";
import {
  headerActionsSingleContent,
  headerSingleContent,
  headerUserMenuSingleContent,
} from "../components/header.js";
import {
  useCopyHookSingleContent,
  useBillingHookSingleContent,
  useAuthHookSingleContent,
} from "../components/hooks.js";
import {
  singleAuthRouteContent,
  singleOrpcRouteContent,
  singleOpenApiOperationsRouteContent,
  singleHealthRouteContent,
  singleOpenapiRouteContent,
  singleOrpcRequestSecurityContent,
  singleApiContextContent,
  singleApiHealthProcedureContent,
  singleApiMeProcedureContent,
  singleApiContractContent,
  singleApiRouterContent,
  singleApiIndexContent,
  singleApiOpenapiContent,
  singleOrpcClientContent,
} from "../api/routes.js";
import {
  singleAdminApiFiles,
  singleApiSupportFiles,
  singleServiceErrorFiles,
} from "../api/admin.js";
import { singleBillingApiFiles } from "../api/billing.js";
import { singleCapabilityApiFiles } from "../api/capabilities.js";
import { gitignoreSingle, readmeSingle } from "../fragments/docs.js";
import { singleHarnessFiles } from "../harness.js";
import {
  canonicalQueryAuthHookFile,
  queryAuthBoundaryFile,
} from "../../../apps/fragments/query-auth.js";
import { requestOwnedSnapshotFile } from "../../../apps/fragments/request-owned-snapshot.js";

export function buildNextFiles(
  projectName: string,
  runtime: "node" | "bun",
  effectiveBilling: BillingProviderName[],
  hasHarness: boolean,
  hasI18n: boolean,
  hasEmail: boolean,
  hasApi: boolean,
  hasAnalytics: boolean,
  secrets: RootSecrets,
  addonMap: AddonInstallerMap,
  deploy?: DeployTarget,
): TemplateFile[] {
  const isConvex = hasAddon(addonMap, "convex");
  const isNone = hasAddon(addonMap, "database:none");
  const hasAuth = hasAddon(addonMap, "auth");
  const hasMessaging = hasAddon(addonMap, "messaging");
  const hasJobs = hasAddon(addonMap, "jobs");
  const hasAdminApi = hasApi && hasAuth && !isNone;
  const hasBilling = effectiveBilling.length > 0;
  const hasPdf = hasAddon(addonMap, "pdf");
  const hasCloudflare = hasAddon(addonMap, "cloudflare");
  const apiCapabilities = {
    manualBilling: effectiveBilling.includes("manual"),
    auth: hasAuth,
    identity: hasApi && hasAuth && !isNone,
    messaging: hasApi && hasMessaging && !isConvex && !isNone,
    notifications: hasApi && hasAddon(addonMap, "notifications"),
    featureFlags: hasApi && (hasAddon(addonMap, "featureFlags") || hasAddon(addonMap, "posthog")),
    jobs: hasApi && hasAuth && hasAddon(addonMap, "jobsApi"),
    storage: hasApi && hasAuth && hasAddon(addonMap, "storage") && !isNone,
  } as const;
  const headerNavigation = {
    agent: hasHarness,
    notifications: apiCapabilities.notifications,
    storage: apiCapabilities.storage,
    featureFlags: apiCapabilities.featureFlags,
    jobs: apiCapabilities.jobs,
  } as const;
  const files: TemplateFile[] = [];
  files.push(
    ...surfaceTranslationFiles({ enabled: hasI18n, framework: "next", sourceRoot: "src" }),
  );
  files.push(
    file(
      "package.json",
      singlePackageJson(
        projectName,
        runtime,
        effectiveBilling,
        hasHarness,
        hasI18n,
        isConvex,
        hasMessaging,
        hasEmail,
        hasApi,
        hasAnalytics,
        hasJobs,
        hasAuth,
        isNone,
        hasAddon(addonMap, "storage") && !isNone,
        hasCloudflare,
        hasPdf,
      ),
    ),
  );
  files.push(
    file(
      "next.config.ts",
      singleNextConfigContent({
        hasHarness,
        hasI18n,
        hasPdf,
        hasCloudflare,
        hasConvex: isConvex,
        billingProviders: effectiveBilling,
        hasAnalytics,
      }),
    ),
  );
  files.push(file("tsconfig.json", singleTsConfigContent()));
  files.push(file("postcss.config.mjs", singlePostCss()));
  files.push(
    file("src/app/globals.css", singleGlobalsCss(hasHarness ? "../../node_modules" : undefined)),
  );
  files.push(file("src/app/layout.tsx", singleLayout(hasI18n)));
  files.push(file("src/app/page.tsx", singleMarketingPage()));
  const marketingOptions = {
    hasAuth,
    hasApi,
    hasBilling,
    hasHarness,
    database: isConvex ? "convex" : isNone ? "none" : "postgres",
  } as const;
  files.push(
    file("src/components/marketing/hero.tsx", singleMarketingHeroContent(marketingOptions)),
  );
  files.push(
    file("src/components/marketing/features.tsx", singleMarketingFeaturesContent(marketingOptions)),
  );
  files.push(
    file("src/components/marketing/closing.tsx", singleMarketingClosingContent(marketingOptions)),
  );
  if (hasAuth && hasEmail) {
    files.push(file("src/app/auth/forgot-password/page.tsx", forgotPasswordPageSingle()));
    files.push(file("src/app/auth/reset-password/page.tsx", resetPasswordPageSingle()));
    files.push(
      file("src/app/auth/magic-link/page.tsx", emailFlowPageContent("magic-link", "next")),
    );
    files.push(
      file("src/app/auth/verify-email/page.tsx", emailFlowPageContent("verify-email", "next")),
    );
  }
  if (hasAuth) {
    files.push(file("src/app/auth/sign-in/page.tsx", signInPageSingle(hasEmail)));
    files.push(file("src/app/auth/sign-up/page.tsx", signUpPageSingle()));
    files.push(
      ...authFeatureFiles({
        router: "next",
        sourceRoot: "src",
        hasEmail,
        hasPasskey: !isConvex && !isNone,
        includePureClientFiles: false,
      }),
    );
    files.push(file("src/app/dashboard/page.tsx", dashboardPageSingle(isConvex)));
    files.push(...singleDashboardFeatureFilesNext(hasBilling, hasApi && !isNone));
    files.push(...profileFeatureFiles("single", "next", hasAdminApi));
    files.push(file("src/app/profile/page.tsx", nextProfilePageContent(isConvex, "single")));
    files.push(
      ...nextRouteLoadingFiles("src", {
        auth: true,
        email: hasEmail,
        billing: hasBilling,
        admin: hasAdminApi,
        agent: hasHarness,
      }),
    );
  }
  files.push(file("src/app/not-found.tsx", singleNotFoundPage()));
  files.push(file("src/app/error.tsx", singleErrorPage()));
  files.push(file("src/app/global-error.tsx", globalErrorFileContent()));
  files.push(...systemFeatureFiles("next", "src", hasAuth, true));
  files.push(file("src/app/loading.tsx", singleLoadingPage()));
  if (hasAuth && hasEmail) {
    files.push(file("src/app/2fa/page.tsx", singleTwoFactorPageContent()));
  }
  if (hasHarness) files.push(file("src/app/agent/page.tsx", singleAgentPageContent()));
  if (hasAuth) {
    files.push(file("src/app/api/auth/[...all]/route.ts", singleAuthRouteContent(hasCloudflare)));
  }
  if (hasApi) {
    files.push(file("src/app/api/rpc/[...path]/route.ts", singleOrpcRouteContent()));
    files.push(file("src/app/api/[...path]/route.ts", singleOpenApiOperationsRouteContent()));
    files.push(file("src/app/api/health/route.ts", singleHealthRouteContent()));
    files.push(file("src/app/api/openapi/route.ts", singleOpenapiRouteContent()));
    files.push(file("src/server/api/request-security.ts", singleOrpcRequestSecurityContent()));
    files.push(
      file(
        "src/server/api/context.ts",
        singleApiContextContent(isConvex, hasAuth, apiCapabilities),
      ),
    );
    files.push(file("src/server/api/procedures/health.ts", singleApiHealthProcedureContent()));
    if (hasAuth) {
      files.push(
        file(
          "src/server/api/procedures/me.ts",
          singleApiMeProcedureContent(apiCapabilities.identity),
        ),
      );
    }
    files.push(
      file(
        "src/server/api/contract.ts",
        singleApiContractContent(hasAdminApi, hasBilling, apiCapabilities),
      ),
    );
    files.push(
      file(
        "src/server/api/router.ts",
        singleApiRouterContent(hasAdminApi, hasBilling, apiCapabilities),
      ),
    );
    files.push(file("src/server/api/index.ts", singleApiIndexContent(apiCapabilities.messaging)));
    files.push(file("src/server/api/openapi.ts", singleApiOpenapiContent()));
    files.push(file("src/lib/orpc.ts", singleOrpcClientContent()));
    if (hasAuth) files.push(...singleApiSupportFiles());
    else if (apiCapabilities.featureFlags) files.push(...singleServiceErrorFiles());
    files.push(...singleCapabilityApiFiles(apiCapabilities, isConvex ? "convex" : "postgres"));
    if (hasAdminApi) files.push(...singleAdminApiFiles(isConvex ? "convex" : "postgres"));
    if (hasBilling) files.push(...singleBillingApiFiles(apiCapabilities.manualBilling));
  }
  if (hasAuth) {
    files.push(
      file(
        "src/app/settings/layout.tsx",
        settingsLayoutSingle(hasBilling, apiCapabilities.identity),
      ),
    );
    files.push(
      ...webSettingsFeatureFiles(
        "src",
        "next",
        apiCapabilities.identity,
        hasEmail,
        !isConvex && !isNone,
      ),
    );
    files.push(...identityPureClientFiles("src"));
    if (apiCapabilities.identity) {
      files.push(file("src/app/settings/actions.ts", settingsActionsContent("single")));
    }
    files.push(
      file(
        "src/app/settings/page.tsx",
        settingsPageSingleContent(
          apiCapabilities.identity,
          hasEmail,
          !isConvex && !isNone,
          apiCapabilities.identity,
        ),
      ),
    );
    if (apiCapabilities.identity) {
      files.push(...webIdentityWorkspaceFiles("next", "single", hasI18n));
    }
    if (hasAdminApi) {
      files.push(...singleNextAdminFeatureFiles(isConvex, hasI18n));
    }
  }
  if (isConvex) {
    if (hasAuth) {
      files.push(file("src/lib/auth-client.ts", authClientSingleConvex(hasEmail)));
      files.push(file("src/server/auth/index.ts", serverAuthSingleConvex()));
    }
    files.push(file("src/server/db/index.ts", serverDbIndexSingleConvex()));
    const convexAll = convexDatabaseFiles(projectName, runtime, "single", {
      auth: hasAuth,
      billing: hasBilling,
      manualBilling: effectiveBilling.includes("manual"),
      email: hasEmail,
      i18n: hasI18n,
      posts: hasAuth,
      identity: apiCapabilities.identity,
      messaging: hasMessaging,
    });
    for (const cf of convexAll) {
      if (cf.path.startsWith("convex/") || cf.path === "convex.json") {
        files.push(cf);
      }
    }
  } else if (isNone) {
    if (hasAuth) {
      files.push(file("src/lib/auth-client.ts", authClientSingle(hasEmail)));
      files.push(file("src/server/auth/index.ts", serverAuthSingle(hasEmail)));
    }
    files.push(file("src/server/db/index.ts", serverDbIndexSingleNone()));
    files.push(file("src/server/db/schema/auth.ts", serverDbAuthSchemaStub()));
  } else {
    if (hasAuth) {
      files.push(file("src/lib/auth-client.ts", authClientSingle(hasEmail)));
      files.push(file("src/server/auth/index.ts", serverAuthSingle(hasEmail)));
    }
    files.push(file("src/server/db/index.ts", serverDbIndexSingle(hasBilling, hasAuth)));
    if (hasAuth) files.push(file("src/server/db/schema/auth.ts", serverDbAuthSchemaStub()));
    if (!hasAuth && !hasBilling) {
      files.push(file("src/server/db/schema/index.ts", serverDbEmptySchema()));
    }
    files.push(file("drizzle.config.ts", serverDrizzleConfigSingle()));
  }
  if (hasAuth && !isConvex) files.push(transactionalAccountDeletionFile("src/server/auth"));
  files.push(file("src/server/observability/index.ts", serverObservabilitySingle()));
  files.push(file("src/lib/utils.ts", uiUtilsContent()));
  files.push(file("src/lib/kernel.ts", singleKernelTypesContent()));
  files.push(...singleWebUiFiles());
  for (const f of webLibFiles("src", "nextjs")) {
    // These renderers share UI files, so retain each emitted path only once.
    if (
      f.path.startsWith("src/lib/") ||
      f.path.startsWith("src/hooks/") ||
      f.path.startsWith("tests/") ||
      f.path.startsWith("src/components/ui/surface") ||
      f.path.startsWith("src/components/Notification") ||
      f.path.startsWith("src/components/form-fields") ||
      f.path.startsWith("src/components/dialogs")
    ) {
      if (!files.some((existing) => existing.path === f.path)) files.push(f);
    }
  }
  files.push(file("src/components/theme-provider.tsx", themeProviderSingleContent()));
  files.push(file("src/components/theme-toggle.tsx", themeToggleSingleContent()));
  if (hasAuth) files.push(queryAuthBoundaryFile("src", hasApi));
  if (hasAuth && hasApi)
    files.push(canonicalQueryAuthHookFile("src"), requestOwnedSnapshotFile("src"));
  if (isConvex) {
    files.push(
      file(
        "src/components/providers.tsx",
        providersSingleContentConvex(hasAnalytics, hasAuth, hasI18n),
      ),
    );
  } else {
    files.push(
      file("src/components/providers.tsx", providersSingleContent(hasAnalytics, hasI18n, hasAuth)),
    );
  }
  const hasTypedAdminNavigation = hasAdminApi;
  files.push(
    file("src/components/header.tsx", headerSingleContent(hasI18n, hasAuth)),
    ...workspaceShellFiles("next", {
      sourceRoot: "src",
      hasAuth,
      hasBilling,
      hasAdminNavigation: hasTypedAdminNavigation,
      hasPdf,
      hasMessaging,
      navigation: headerNavigation,
    }),
  );
  if (hasAuth) {
    files.push(
      file(
        "src/components/header-actions.tsx",
        headerActionsSingleContent(hasI18n, headerNavigation.notifications),
      ),
    );
    files.push(
      file(
        "src/components/header-user-menu.tsx",
        headerUserMenuSingleContent(
          hasBilling,
          hasTypedAdminNavigation,
          hasMessaging,
          hasPdf,
          headerNavigation,
        ),
      ),
    );
  }
  files.push(file("src/hooks/use-copy.ts", useCopyHookSingleContent()));
  if (hasApi && effectiveBilling.length > 0) {
    files.push(file("src/hooks/use-billing.ts", useBillingHookSingleContent()));
  }
  if (hasAuth) files.push(file("src/hooks/use-auth.ts", useAuthHookSingleContent()));
  files.push(gitignoreSingle());
  const dbType = isConvex ? "convex" : isNone ? "none" : "postgres";
  files.push(
    readmeSingle(projectName, hasEmail, {
      framework: "nextjs",
      hasHarness,
      database: dbType,
      deploy: deploy ?? (hasCloudflare ? "cloudflare" : "none"),
      billing: effectiveBilling,
      auth: hasAuth,
    }),
  );
  const envAudience = {
    framework: "nextjs",
    hasHarness,
    hasMobile: false,
    database: dbType,
    capabilities: audienceCapabilities(addonMap, {
      billing: effectiveBilling,
      overrides: {
        transport: hasApi,
        auth: hasAuth,
        analytics: hasAnalytics,
        storage: hasAddon(addonMap, "storage"),
        jobs: hasJobs,
        agent: hasHarness,
        email: hasEmail,
      },
    }),
  } as const;
  files.push(
    filteredEnvExample(
      projectName,
      secrets,
      effectiveBilling,
      hasEmail,
      runtime,
      dbType,
      envAudience,
    ),
  );
  files.push(
    filteredEnvLocal(
      projectName,
      secrets,
      effectiveBilling,
      runtime,
      dbType,
      envAudience,
      hasEmail,
    ),
  );
  files.push(...singleEnvFiles(addonMap, "nextjs", hasEmail));
  if (hasI18n) {
    files.push(...i18nFiles({ mode: "single", runtime, framework: "nextjs", addons: addonMap }));
  }

  files.push(
    ...(servicesFiles(
      { mode: "single", runtime, framework: "nextjs", addons: addonMap } as {
        mode: "single";
        runtime: "node" | "bun";
        framework: "nextjs";
        addons: typeof addonMap;
      },
      runtime,
    ) as TemplateFile[]),
  );

  const billingArg =
    effectiveBilling.length > 0
      ? ({ mode: "single" as const, runtime, addons: addonMap } as {
          mode: "single";
          runtime: "node" | "bun";
          addons: typeof addonMap;
        })
      : ({
          mode: "single" as const,
          runtime,
          addons: {
            stripe: { inUse: false },
            chargily: { inUse: false },
            paddle: { inUse: false },
            polar: { inUse: false },
            billing: { inUse: false },
          } as never,
        } as never);

  if (hasApi && hasBilling) files.push(...(billingFiles(billingArg, runtime) as TemplateFile[]));
  if (hasEmail) {
    files.push(
      ...(emailFiles({ mode: "single", runtime, i18n: hasI18n }, runtime) as TemplateFile[]),
    );
  }
  if (hasAnalytics) {
    files.push(
      ...(analyticsFiles(
        { mode: "single", runtime, deploy: hasCloudflare ? "cloudflare" : "none" },
        runtime,
      ) as TemplateFile[]),
    );
  }

  if (hasHarness) {
    files.push(...singleHarnessFiles(projectName, runtime, "nextjs", effectiveBilling));
  }

  return files;
}
