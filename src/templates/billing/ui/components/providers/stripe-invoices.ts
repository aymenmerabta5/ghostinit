export function stripeInvoicesContent(hookImportPath: string): string {
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import { formatBillingInvoiceAmount } from "@/lib/billing-money";
import { formatBillingInvoiceStatus } from "../../status-labels";
import type { Inv } from "${hookImportPath}";

function invoiceVariant(invoice: Inv): "success" | "destructive" | "outline" {
  if (invoice.paid || invoice.status === "paid") return "success";
  if (invoice.status === "uncollectible") return "destructive";
  return "outline";
}

export function StripeInvoices({ invoices }: { invoices: Inv[] }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const locale = useSurfaceLocale();
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold tracking-[-0.015em]">{t("invoices")}</h3>
      {invoices.length === 0 ? (
        <Empty className="border-dashed bg-transparent"><EmptyHeader><EmptyTitle className="text-base">{t("noInvoices")}</EmptyTitle><EmptyDescription>{t("noInvoicesDescription")}</EmptyDescription></EmptyHeader></Empty>
      ) : (
        <ul className="divide-y">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <span className="text-sm font-medium tabular-nums">{formatBillingInvoiceAmount(invoice, locale)}</span>
              <div className="flex items-center gap-3">
                <Badge variant={invoiceVariant(invoice)}>{formatBillingInvoiceStatus(invoice.status, t)}</Badge>
                {invoice.hostedUrl ? <a className="text-sm underline underline-offset-4" href={invoice.hostedUrl} target="_blank" rel="noreferrer">{t("open")}</a> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
`;
}
