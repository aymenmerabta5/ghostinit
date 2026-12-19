import { file, type TemplateFile } from "../shared.js";
import type { BillingProviderName } from "../../lib/addons.js";
import { BILLING_PROVIDERS } from "../../lib/constants.js";
import {
  tanstackRootDocumentContent,
  notFoundFileContent,
  systemFeatureFiles,
  unauthorizedFileContent,
  forbiddenFileContent,
} from "./fragments/layout.js";
import {
  buildMarketingPageContent,
  marketingFeaturesComponentContent,
  marketingFooterComponentContent,
  marketingHeroComponentContent,
  marketingQuickStartComponentContent,
} from "./fragments/marketing.js";
import type { MarketingOptions } from "./fragments/marketing/shared.js";
import { signInPageContent, signUpPageContent, twoFactorPageContent } from "./fragments/auth.js";
import { authFeatureFiles } from "./fragments/auth/feature.js";
import {
  tanstackDashboardFeatureFiles,
  tanstackDashboardRouteContent,
} from "./fragments/dashboard-tanstack.js";
import { recoveryFiles } from "./fragments/recovery/index.js";
import { settingsFiles } from "./fragments/settings/index.js";
import { profileFeatureFiles, tanstackProfilePageContent } from "./fragments/profile/index.js";
import { webIdentityWorkspaceFiles } from "./fragments/identity-workspace/index.js";
import { billingFiles } from "./fragments/billing/index.js";
import { tanstackAdminFiles } from "./fragments/admin/index.js";
import { manifestFileContent, robotsFileContent, sitemapFileContent } from "./fragments/seo.js";
import { tanstackInstrumentationContent } from "./fragments/instrumentation.js";

export function tanstackPageFiles(
  hasEmail = true,
  isConvex = false,
  hasAuth = true,
  hasApi = true,
  isPostgres = true,
  hasI18n = false,
  hasBilling = true,
  selectedBilling: readonly BillingProviderName[] = BILLING_PROVIDERS,
  hasHarness = false,
): TemplateFile[] {
  const hasAdminUi = hasAuth && hasApi && (isConvex || isPostgres);
  return [
    rootRoute(hasI18n),
    ...systemFeatureFiles("tanstack", "apps/web/src", hasAuth),
    ...marketingFiles({
      hasAuth,
      hasApi,
      hasBilling,
      hasHarness,
      database: isConvex ? "convex" : isPostgres ? "postgres" : "none",
    }),
    ...(hasAuth
      ? [
          signInRoute(hasEmail),
          signUpRoute(),
          ...authFormComponents(hasEmail, isPostgres),
          ...(hasEmail ? [twoFactorRoute()] : []),
          ...recoveryFiles("tanstack", hasEmail),
          dashboardRoute(isConvex),
          ...tanstackDashboardFeatureFiles(hasBilling, hasAdminUi),
          ...profileFeatureFiles("monorepo", "tanstack", hasAdminUi),
          file("apps/web/src/routes/profile.tsx", tanstackProfilePageContent(isConvex)),
          ...settingsFiles(
            "tanstack",
            isConvex,
            hasApi && (isPostgres || isConvex),
            hasBilling,
            hasEmail,
            isPostgres,
          ),
          ...(hasApi && (isPostgres || isConvex)
            ? webIdentityWorkspaceFiles("tanstack", "monorepo", hasI18n)
            : []),
        ]
      : []),
    ...(hasBilling ? billingFiles("tanstack", isConvex, selectedBilling) : []),
    ...(hasAdminUi ? tanstackAdminFiles(isConvex, hasI18n) : []),
    ...(hasAuth ? [unauthorizedRoute(), forbiddenRoute()] : []),
    notFoundRoute(),
    sitemap(hasBilling, hasAuth),
    robots(),
    manifest(),
    instrumentation(),
  ];
}

function rootRoute(hasI18n = false): TemplateFile {
  return file("apps/web/src/routes/__root.tsx", tanstackRootDocumentContent(hasI18n));
}

function marketingFiles(options: MarketingOptions): TemplateFile[] {
  return [
    file("apps/web/src/routes/index.tsx", buildMarketingPageContent("tanstack")),
    file(
      "apps/web/src/components/marketing/hero.tsx",
      marketingHeroComponentContent("tanstack", options),
    ),
    file(
      "apps/web/src/components/marketing/features.tsx",
      marketingFeaturesComponentContent("tanstack", options),
    ),
    file(
      "apps/web/src/components/marketing/quick-start.tsx",
      marketingQuickStartComponentContent("tanstack"),
    ),
    file(
      "apps/web/src/components/marketing/footer.tsx",
      marketingFooterComponentContent("tanstack", options.hasBilling, options),
    ),
  ];
}

function signInRoute(hasEmail = true): TemplateFile {
  return file("apps/web/src/routes/auth/sign-in.tsx", signInPageContent("tanstack", hasEmail));
}

function signUpRoute(): TemplateFile {
  return file("apps/web/src/routes/auth/sign-up.tsx", signUpPageContent("tanstack"));
}

function authFormComponents(hasEmail = true, hasPasskey = true): TemplateFile[] {
  return authFeatureFiles({ router: "tanstack", hasEmail, hasPasskey });
}

function twoFactorRoute(): TemplateFile {
  return file("apps/web/src/routes/2fa.tsx", twoFactorPageContent("tanstack"));
}

function dashboardRoute(isConvex = false): TemplateFile {
  return file("apps/web/src/routes/dashboard.tsx", tanstackDashboardRouteContent(isConvex));
}

function unauthorizedRoute(): TemplateFile {
  return file("apps/web/src/routes/unauthorized.tsx", unauthorizedFileContent("tanstack"));
}

function forbiddenRoute(): TemplateFile {
  return file("apps/web/src/routes/forbidden.tsx", forbiddenFileContent("tanstack"));
}

function notFoundRoute(): TemplateFile {
  return file("apps/web/src/routes/$notFound.tsx", notFoundFileContent("tanstack"));
}
function sitemap(hasBilling = true, hasAuth = true): TemplateFile {
  return file("apps/web/public/sitemap.xml", sitemapFileContent("tanstack", hasBilling, hasAuth));
}
function robots(): TemplateFile {
  return file("apps/web/public/robots.txt", robotsFileContent("tanstack"));
}
function manifest(): TemplateFile {
  return file("apps/web/public/manifest.webmanifest", manifestFileContent("tanstack"));
}
function instrumentation(): TemplateFile {
  return file("apps/web/src/instrumentation.ts", tanstackInstrumentationContent());
}
