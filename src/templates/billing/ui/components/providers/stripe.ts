import { panelCapabilities } from "../provider-capabilities.js";

export function stripePanelContent(hookImportPath: string): string {
  const caps = panelCapabilities("stripe");
  const icons = ["CopyIcon", "CreditCardIcon", ...(caps.portal ? ["ExternalLinkIcon"] : [])].join(
    ", ",
  );
  const portalButton = caps.portal
    ? `\n          <Button variant="outline" disabled={isCheckoutLoading} onClick={() => void handlePortal("stripe")}><ExternalLinkIcon data-icon="inline-start" />{t("customerPortal")}</Button>`
    : "";
  const invoicesImport = caps.invoices
    ? '\nimport { StripeInvoices } from "./stripe-invoices";'
    : "";
  const invoicesBinding = caps.invoices ? "invoices, " : "";
  const portalBinding = caps.portal ? "handlePortal, " : "";
  const invoicesState = caps.invoices
    ? '\n  const stripeInvs = invoices.filter((invoice) => invoice.provider === "stripe");'
    : "";
  const invoicesSection = caps.invoices
    ? '\n        <div aria-hidden className="ui-rule" />\n        <StripeInvoices invoices={stripeInvs} />'
    : "";
  return `"use client";
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useSurfaceTranslations } from "@/lib/translations";
import { ${icons} } from "../icons";${invoicesImport}
import { StripeSubscriptions } from "./stripe-subscriptions";
import type { BillingPageState } from "${hookImportPath}";

export function StripePanel({ billing }: { billing: BillingPageState }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const { subscriptions, ${invoicesBinding}subsLoading, isCheckoutLoading, pastDue, handleCheckout, ${portalBinding}copySuccessUrl } = billing;
  const stripeSubs = subscriptions.filter((subscription) => subscription.provider === "stripe");${invoicesState}
  return (
    <Card className="ui-frame">
      <CardHeader className="gap-3 border-b border-border/70">
        <div className="flex flex-col gap-1.5">
          <CardTitle as="h2" className="tracking-[-0.02em]">{t("stripeTitle")}</CardTitle>
          <CardDescription className="max-w-[60ch]">{t("stripeDescription")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 pt-5 sm:pt-6">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void handleCheckout("stripe")} disabled={isCheckoutLoading}>{isCheckoutLoading ? <Spinner data-icon="inline-start" /> : <CreditCardIcon data-icon="inline-start" />}{t("checkout")}</Button>${portalButton}
          <Button variant="ghost" onClick={() => void copySuccessUrl()}><CopyIcon data-icon="inline-start" />{t("copySuccessUrl")}</Button>
        </div>
        {pastDue ? <Alert variant="warning"><AlertTitle>{t("paymentPastDue")}</AlertTitle><AlertDescription className="max-w-[60ch]">{t("paymentPastDueDescription")}</AlertDescription></Alert> : null}
        <StripeSubscriptions subscriptions={stripeSubs} loading={subsLoading} />${invoicesSection}
      </CardContent>
      <CardFooter className="border-t border-border/70 pt-5 text-[0.8125rem] leading-5 text-muted-foreground">
        <p className="max-w-[65ch]">{t("stripeFlowDescription")}</p>
      </CardFooter>
    </Card>
  );
}
`;
}
