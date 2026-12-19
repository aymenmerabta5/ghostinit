export function manualHistoryContent(): string {
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import { formatManualAmount, type ManualPayment } from "../model";

function statusBadge(status: ManualPayment["status"]): { variant: "outline" | "secondary" | "destructive"; label: "manualPending" | "manualApproved" | "manualRejected" } {
  if (status === "approved") return { variant: "secondary", label: "manualApproved" };
  if (status === "rejected") return { variant: "destructive", label: "manualRejected" };
  return { variant: "outline", label: "manualPending" };
}

export function ManualPaymentHistory({ items, renderReceipt }: { items: ManualPayment[]; renderReceipt: (id: string) => React.ReactNode }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const locale = useSurfaceLocale();
  if (items.length === 0) return <Empty className="border-dashed bg-transparent"><EmptyHeader><EmptyTitle>{t("manualHistoryEmpty")}</EmptyTitle><EmptyDescription>{t("manualHistoryEmptyHelp")}</EmptyDescription></EmptyHeader></Empty>;
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const badge = statusBadge(item.status);
        return (
          <li key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-base font-medium tabular-nums">{formatManualAmount(item.amountMinor, locale)}</span>
                <span className="text-sm text-muted-foreground"><bdi>{item.method}</bdi> · <time dateTime={item.createdAt}><bdi>{new Date(item.createdAt).toLocaleString(locale)}</bdi></time></span>
                {item.reference ? <span className="break-words text-sm text-muted-foreground">{t("manualReference")}: <bdi>{item.reference}</bdi></span> : null}
              </div>
              <Badge variant={badge.variant}>{t(badge.label)}</Badge>
            </div>
            {item.reason ? <p className="break-words text-sm"><span className="text-muted-foreground">{t("manualReviewNote")}: </span><bdi>{item.reason}</bdi></p> : null}
            {renderReceipt(item.id)}
          </li>
        );
      })}
    </ul>
  );
}
`;
}
