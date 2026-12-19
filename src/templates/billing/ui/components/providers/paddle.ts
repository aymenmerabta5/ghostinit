import { panelCapabilities, panelRendersInvoices } from "../provider-capabilities.js";

export function paddlePanelContent(hookImportPath: string): string {
  const caps = panelCapabilities("paddle");
  const rendersInvoices = panelRendersInvoices("paddle");
  const icons = ["CreditCardIcon", ...(caps.portal ? ["ExternalLinkIcon"] : [])].join(", ");
  const portalButton = caps.portal
    ? `\n          <Button variant="outline" disabled={isCheckoutLoading} onClick={() => void handlePortal("paddle")}><ExternalLinkIcon data-icon="inline-start" />{t("customerPortal")}</Button>`
    : "";
  const portalBinding = caps.portal ? ", handlePortal" : "";
  const invoicesImport = rendersInvoices
    ? '\nimport { BillingInvoices } from "../billing-invoices";'
    : "";
  const invoicesBinding = rendersInvoices ? "invoices, " : "";
  const invoicesSection = rendersInvoices
    ? `\n        <BillingInvoices invoices={invoices.filter((invoice) => invoice.provider === "paddle")} />`
    : "";
  return `"use client";
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import { ${icons} } from "../icons";
import { formatBillingSubscriptionStatus } from "../../status-labels";${invoicesImport}
import type { BillingPageState } from "${hookImportPath}";

type StatusVariant = "success" | "warning" | "destructive" | "outline";
function statusVariant(status: string): StatusVariant {
  if (status === "active" || status === "trialing") return "success";
  if (status === "past_due" || status === "unpaid") return "destructive";
  if (status === "paused" || status === "incomplete") return "warning";
  return "outline";
}
function periodEnd(value: string | Date | null | undefined, locale: string): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(locale);
}

export function PaddlePanel({ billing }: { billing: BillingPageState }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const locale = useSurfaceLocale();
  const { subscriptions, ${invoicesBinding}subsLoading, isCheckoutLoading, pastDue, handleCheckout${portalBinding} } = billing;
  const paddleSubs = subscriptions.filter((subscription) => subscription.provider === "paddle");
  const paddleCurrent = paddleSubs.find((subscription) => subscription.status === "active" || subscription.status === "trialing");
  return (
    <Card className="ui-frame">
      <CardHeader className="gap-3 border-b border-border/70">
        <div className="flex flex-col gap-1.5">
          <CardTitle as="h2" className="tracking-[-0.02em]">{t("paddleTitle")}</CardTitle>
          <CardDescription className="max-w-[60ch]">{t("paddleDescription")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 pt-5 sm:pt-6">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void handleCheckout("paddle")} disabled={isCheckoutLoading}>{isCheckoutLoading ? <Spinner data-icon="inline-start" /> : <CreditCardIcon data-icon="inline-start" />}{t("checkout")}</Button>${portalButton}
        </div>
        {pastDue ? <Alert variant="warning"><AlertTitle>{t("paymentPastDue")}</AlertTitle><AlertDescription className="max-w-[60ch]">{t("paymentPastDueDescription")}</AlertDescription></Alert> : null}
        <Alert><AlertTitle>{t("merchantOfRecordTitle")}</AlertTitle><AlertDescription className="max-w-[60ch]">{t("paddleTaxDescription")}</AlertDescription></Alert>${invoicesSection}
        <div aria-hidden className="ui-rule" />
        <section className="flex flex-col gap-3">
          <h3 className="text-base font-semibold tracking-[-0.015em]">{t("subscriptions")}</h3>
          {!subsLoading && paddleCurrent ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/30 px-3 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium"><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />{formatBillingSubscriptionStatus(paddleCurrent.status, t)}</span>
              {paddleCurrent.currentPeriodEnd ? <span className="text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">{t("renews", { date: periodEnd(paddleCurrent.currentPeriodEnd, locale) })}</span> : null}
            </div>
          ) : null}
          {subsLoading ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("loadingSubscriptions")}><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
          ) : paddleSubs.length === 0 ? (
            <Empty className="border-dashed bg-transparent"><EmptyHeader><EmptyTitle className="text-base">{t("noSubscriptionsTitle")}</EmptyTitle><EmptyDescription>{t("noSubscriptionsDescription")}</EmptyDescription></EmptyHeader></Empty>
          ) : (
            <ul className="divide-y">
              {paddleSubs.map((subscription) => (
                <li key={subscription.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(subscription.status)}>{formatBillingSubscriptionStatus(subscription.status, t)}</Badge>
                    <span className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{subscription.provider}</span>
                  </div>
                  <span className="text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">{periodEnd(subscription.currentPeriodEnd, locale)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
      <CardFooter className="border-t border-border/70 pt-5 text-[0.8125rem] leading-5 text-muted-foreground">
        <p className="max-w-[65ch]">{t("paddleFlowDescription")}</p>
      </CardFooter>
    </Card>
  );
}
`;
}
