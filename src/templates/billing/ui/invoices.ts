/** Account-owned invoice records remain visible independently of subscription state. */
export function billingInvoicesContent(): string {
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import { formatBillingInvoiceAmount } from "@/lib/billing-money";
import { formatBillingInvoiceStatus } from "../status-labels";

export interface BillingInvoiceRecord { id: string; provider: string; amount: number; currency?: string; status: string; paid: boolean; }

function invoiceVariant(invoice: BillingInvoiceRecord): "success" | "destructive" | "outline" {
  if (invoice.paid || invoice.status === "paid") return "success";
  if (invoice.status === "uncollectible") return "destructive";
  return "outline";
}

export function BillingInvoices({ invoices }: { invoices: readonly BillingInvoiceRecord[] }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const locale = useSurfaceLocale();
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold tracking-[-0.015em]">{t("invoices")}</h3>
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">{t("invoiceDescription")}</p>
      </div>
      {invoices.length === 0 ? (
        <Empty className="border-dashed bg-transparent"><EmptyHeader><EmptyTitle className="text-base">{t("noInvoices")}</EmptyTitle><EmptyDescription>{t("noInvoicesDescription")}</EmptyDescription></EmptyHeader></Empty>
      ) : (
        <ul className="divide-y">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="flex min-w-0 items-center gap-3">
                <span className="text-sm font-medium tabular-nums">{formatBillingInvoiceAmount(invoice, locale)}</span>
                <span className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{invoice.provider}</span>
              </div>
              <Badge variant={invoiceVariant(invoice)}>{formatBillingInvoiceStatus(invoice.status, t)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
`;
}
