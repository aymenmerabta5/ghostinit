import { panelCapabilities, panelRendersInvoices } from "../provider-capabilities.js";

export { polarBenefitsContent } from "./polar-benefits.js";
export { polarSubscriptionsContent } from "./polar-subscriptions.js";

export function polarPanelContent(hookImportPath: string): string {
  const caps = panelCapabilities("polar");
  const rendersInvoices = panelRendersInvoices("polar");
  const icons = ["CreditCardIcon", ...(caps.portal ? ["ExternalLinkIcon"] : [])].join(", ");
  const portalButton = caps.portal
    ? `\n          <Button variant="outline" disabled={isCheckoutLoading} onClick={() => void handlePortal("polar")}><ExternalLinkIcon data-icon="inline-start" />{t("customerPortal")}</Button>`
    : "";
  const portalBinding = caps.portal ? ", handlePortal" : "";
  const invoicesImport = rendersInvoices
    ? '\nimport { BillingInvoices } from "../billing-invoices";'
    : "";
  const invoicesBinding = rendersInvoices ? "invoices, " : "";
  const invoicesSection = rendersInvoices
    ? `\n        <BillingInvoices invoices={invoices.filter((invoice) => invoice.provider === "polar")} />`
    : "";
  return `"use client";
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useSurfaceTranslations } from "@/lib/translations";
import { ${icons} } from "../icons";
import { PolarBenefits } from "./polar-benefits";
import { PolarSubscriptions } from "./polar-subscriptions";${invoicesImport}
import type { BillingPageState } from "${hookImportPath}";

export function PolarPanel({ billing }: { billing: BillingPageState }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const { subscriptions, ${invoicesBinding}subsLoading, isCheckoutLoading, pastDue, licenseKey, usageEvents, handleCheckout${portalBinding}, copyText } = billing;
  const polarSubscriptions = subscriptions.filter((subscription) => subscription.provider === "polar");
  return (
    <Card className="ui-frame">
      <CardHeader className="gap-3 border-b border-border/70">
        <div className="flex flex-col gap-1.5">
          <CardTitle as="h2" className="tracking-[-0.02em]">{t("polarTitle")}</CardTitle>
          <CardDescription className="max-w-[60ch]">{t("polarDescription")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 pt-5 sm:pt-6">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void handleCheckout("polar")} disabled={isCheckoutLoading}>{isCheckoutLoading ? <Spinner data-icon="inline-start" /> : <CreditCardIcon data-icon="inline-start" />}{t("checkout")}</Button>${portalButton}
        </div>
        {pastDue ? <Alert variant="warning"><AlertTitle>{t("paymentPastDue")}</AlertTitle><AlertDescription className="max-w-[60ch]">{t("paymentPastDueDescription")}</AlertDescription></Alert> : null}
        <PolarBenefits licenseKey={licenseKey} usageEvents={usageEvents} copyText={copyText} />
        <div aria-hidden className="ui-rule" />
        <PolarSubscriptions subscriptions={polarSubscriptions} loading={subsLoading} />${invoicesSection}
      </CardContent>
      <CardFooter className="border-t border-border/70 pt-5 text-[0.8125rem] leading-5 text-muted-foreground">
        <p className="max-w-[65ch]">{t("polarFlowDescription")}</p>
      </CardFooter>
    </Card>
  );
}
`;
}
