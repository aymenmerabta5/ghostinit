import { file, type TemplateFile } from "../../../shared.js";
import type { BillingProviderName } from "../../../../lib/addons.js";
import { BILLING_PROVIDERS } from "../../../../lib/constants.js";

export type RouterType = "next" | "tanstack";

export function billingPresentationContent(
  router: RouterType = "next",
  selected: readonly BillingProviderName[] = BILLING_PROVIDERS,
): string {
  const hookImport = "./use-billing-page";
  const hasPaymentLinks = router === "tanstack" && selected.includes("chargily");
  const hasSnapshotState = router === "tanstack";
  const hasManual = selected.includes("manual");
  if (hasManual && selected.every((provider) => provider === "manual")) {
    return `"use client";
import type * as React from "react";
import { ManualBillingPanel } from "@/features/manual-payments/screen";
import { useSurfaceTranslations } from "@/lib/translations";
export function BillingPage(): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="flex min-w-0 flex-col gap-10 sm:gap-14">
        <header className="flex flex-col gap-3">
          <div aria-hidden className="ui-spectral h-px w-12" />
          <div className="flex flex-col gap-2">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
            <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("manualDescription")}</p>
          </div>
        </header>
        <ManualBillingPanel />
      </div>
    </main>
  );
}
`;
  }
  const extraImports = [
    hasPaymentLinks ? 'import { BillingPaymentLinkForm } from "./payment-link-form";' : "",
    hasManual ? 'import { ManualBillingPanel } from "@/features/manual-payments/screen";' : "",
  ]
    .filter(Boolean)
    .join("\n");
  return `"use client";
import * as React from "react";
${hasSnapshotState ? 'import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";' : ""}
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { BillingEmptyState } from "./components/billing-empty-state";
import { BillingInvoices } from "./components/billing-invoices";
import { useBillingPage } from "${hookImport}";
import { useSurfaceTranslations } from "@/lib/translations";
import { supportsBillingPortal } from "./provider-options";
import { formatBillingSubscriptionStatus } from "./status-labels";
${extraImports}${extraImports ? "\n" : ""}
function BillingContent(): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const { subscriptions, invoices, subsLoading, isCheckoutLoading, pastDue, handleCheckout, handlePortal${hasSnapshotState ? ", snapshotError, refresh, refreshing" : ""}${hasPaymentLinks ? ", canCreatePaymentLinks" : ""} } = useBillingPage();
  const hasSubs = subscriptions.length > 0;
  const showSubscriptions = ${hasSnapshotState ? "!snapshotError || hasSubs" : "true"};
  const showInvoices = ${hasSnapshotState ? "!snapshotError || invoices.length > 0" : "true"};
  return (
    <div className="ui-stagger flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <div aria-hidden className="ui-spectral h-px w-12" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
            <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("description")}</p>
          </div>
          {!subsLoading${hasSnapshotState ? " && !snapshotError" : ""} ? <Badge variant={pastDue ? "destructive" : hasSubs ? "secondary" : "outline"}>{pastDue ? t("paymentPastDue") : hasSubs ? t("activeSubscriptions", { count: subscriptions.length }) : t("noSubscriptionsBadge")}</Badge> : null}
        </div>
      </header>
      ${hasSnapshotState ? '{snapshotError ? <Alert variant="destructive" role="alert"><AlertTitle>{t("dataUnavailable")}</AlertTitle><AlertDescription><Button type="button" size="sm" variant="outline" disabled={refreshing} aria-busy={refreshing} onClick={() => void refresh()}>{t("refresh")}</Button></AlertDescription></Alert> : null}' : ""}
      <BillingEmptyState disabled={isCheckoutLoading} onCheckout={handleCheckout} />
      ${hasPaymentLinks ? "<BillingPaymentLinkForm allowed={canCreatePaymentLinks} />" : ""}
      {subsLoading ? (
        <div className="flex flex-col gap-3" aria-label={t("loadingSubscriptions")}>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {showSubscriptions ? (
            <Card>
              <CardHeader className="gap-1.5">
                <CardTitle as="h2" className="text-base">{t("subscriptions")}</CardTitle>
                <CardDescription>{t("configuredProviders")}</CardDescription>
              </CardHeader>
              <CardContent>
                {subscriptions.length === 0 ? (
                  <Empty className="border-dashed bg-transparent"><EmptyHeader><EmptyTitle>{t("noSubscriptionsTitle")}</EmptyTitle><EmptyDescription>{t("noSubscriptionsDescription")}</EmptyDescription></EmptyHeader></Empty>
                ) : (
                  <ul className="divide-y">
                    {subscriptions.map((subscription) => (
                      <li key={subscription.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{subscription.provider}</span>
                          <span className="text-sm font-medium">{formatBillingSubscriptionStatus(subscription.status, t)}</span>
                        </div>
                        {supportsBillingPortal(subscription.provider) ? <Button size="sm" variant="outline" disabled={isCheckoutLoading} onClick={() => handlePortal(subscription.provider)}>{t("customerPortal")}</Button> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
          {showInvoices ? <BillingInvoices invoices={invoices} /> : null}
        </div>
      )}
${hasManual ? "      <ManualBillingPanel />\n" : ""}    </div>
  );
}

export function BillingPage(): React.JSX.Element {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <BillingContent />
    </main>
  );
}
`;
}

export function billingEmptyStateContent(
  _selected: readonly BillingProviderName[] = BILLING_PROVIDERS,
): string {
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import type { ProviderName } from "../model";
import { BILLING_PROVIDERS } from "../provider-options";

export function BillingEmptyState({ disabled, onCheckout }: { disabled: boolean; onCheckout: (provider: ProviderName) => void }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  return (
    <Card>
      <CardHeader className="gap-1.5">
        <CardTitle as="h2" className="text-base">{t("configuredProviders")}</CardTitle>
        <CardDescription className="max-w-[60ch]">{t("providerDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {BILLING_PROVIDERS.map((provider) => (
            <li key={provider.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <span className="text-sm font-medium">{provider.label}</span>
              <Button size="sm" variant="outline" disabled={disabled} onClick={() => onCheckout(provider.id)}>{t("checkout")}</Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
`;
}

const nextBillingContent = `export { BillingPage as default } from "@/features/billing/billing-page";
`;

function tanstackBillingContentInternal(_isConvex = false, hasOnline = true): string {
  return `import { createFileRoute } from '@tanstack/react-router'
import { BillingPage } from "@/features/billing/billing-page";
import { ${hasOnline ? "loadInitialBillingSnapshot, " : ""}loadProtectedRoute, requireProtectedRoute } from "@/lib/protected-route";

export const Route = createFileRoute('/billing')({
  beforeLoad: ({ context }) => requireProtectedRoute(context.queryClient),
  loader: ({ context }) => ${
    hasOnline
      ? `Promise.all([
    loadProtectedRoute(context),
    loadInitialBillingSnapshot(context),
  ])`
      : "loadProtectedRoute(context)"
  },
  component: BillingPage,
})
`;
}

export function billingPageContent(
  router: RouterType = "next",
  isConvex = false,
  hasOnline = true,
): string {
  if (router === "tanstack") return tanstackBillingContentInternal(isConvex, hasOnline);
  return nextBillingContent;
}

export function billingPage(
  router: RouterType = "next",
  isConvex = false,
  hasOnline = true,
): TemplateFile {
  if (router === "tanstack") {
    return file(
      "apps/web/src/routes/billing.tsx",
      tanstackBillingContentInternal(isConvex, hasOnline),
    );
  }
  return file("apps/web/src/app/billing/page.tsx", nextBillingContent);
}
