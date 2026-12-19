export function stripeSubscriptionsContent(hookImportPath: string): string {
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import { formatBillingSubscriptionStatus } from "../../status-labels";
import type { Sub } from "${hookImportPath}";

type StatusVariant = "success" | "warning" | "destructive" | "outline";
function statusVariant(status: string): StatusVariant {
  if (status === "active" || status === "trialing") return "success";
  if (status === "past_due" || status === "unpaid") return "destructive";
  if (status === "paused" || status === "incomplete") return "warning";
  return "outline";
}
function periodEnd(value: Sub["currentPeriodEnd"], locale: string): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(locale);
}

export function StripeSubscriptions({ subscriptions, loading }: { subscriptions: Sub[]; loading: boolean }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const locale = useSurfaceLocale();
  const current = subscriptions.find((subscription) => subscription.status === "active" || subscription.status === "trialing");
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold tracking-[-0.015em]">{t("subscriptions")}</h3>
        {!loading && subscriptions.length > 0 ? <span className="text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">{subscriptions.length}</span> : null}
      </div>
      {loading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("loadingSubscriptions")}>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : subscriptions.length === 0 ? (
        <Empty className="border-dashed bg-transparent">
          <EmptyHeader>
            <EmptyTitle className="text-base">{t("noSubscriptionsTitle")}</EmptyTitle>
            <EmptyDescription>{t("noSubscriptionsDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          {current ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/30 px-3 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium"><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />{formatBillingSubscriptionStatus(current.status, t)}</span>
              {current.currentPeriodEnd ? <span className="text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">{t("renews", { date: periodEnd(current.currentPeriodEnd, locale) })}</span> : null}
            </div>
          ) : null}
          <ul className="divide-y">
            {subscriptions.map((subscription) => (
              <li key={subscription.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(subscription.status)}>{formatBillingSubscriptionStatus(subscription.status, t)}</Badge>
                    <span className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{subscription.provider}</span>
                  </div>
                  <span className="text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">{periodEnd(subscription.currentPeriodEnd, locale)}</span>
                </div>
                {subscription.customerId ? <span className="max-w-[18ch] truncate font-mono text-[0.6875rem] leading-4 text-muted-foreground" title={subscription.customerId}>{subscription.customerId}</span> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
`;
}
