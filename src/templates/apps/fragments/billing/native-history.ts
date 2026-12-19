import { nativeI18nImportPath, nativeI18nTemplate } from "../native-i18n.js";
import {
  nativeBillingAlias,
  type NativeBillingMode,
  type NativeBillingPlatform,
} from "./native-platform.js";

export type BillingHistoryKind = "subscriptions" | "invoices";

export function billingHistoryCard(source: string, kind: BillingHistoryKind): string {
  const line = source.split("\n").find((value) => value.includes(`${kind}.map((item)`));
  if (!line) throw new Error(`Native billing ${kind} card is missing`);
  return line
    .trim()
    .replaceAll("snapshot.isPending", "isPending")
    .replaceAll("snapshot.error", "readError");
}

export function nativeBillingHistoryCardContent(
  platform: NativeBillingPlatform,
  mode: NativeBillingMode,
  source: string,
  hasI18n: boolean,
  kind: BillingHistoryKind,
): string {
  const native = platform === "expo";
  const name = kind === "subscriptions" ? "SubscriptionsCard" : "InvoicesCard";
  const itemType = kind === "subscriptions" ? "SubscriptionView" : "InvoiceView";
  if (!native) {
    return `import type * as React from "react";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ${itemType} } from "../model";
import { ${kind === "invoices" ? "formatBillingInvoiceStatus" : "formatBillingSubscriptionStatus"} } from "../status-labels";
${kind === "invoices" ? `import { formatBillingInvoiceAmount } from "${nativeBillingAlias(platform, mode)}/lib/billing-money";` : ""}
${hasI18n ? `import type { NamespaceTranslate } from "${nativeI18nImportPath("desktop", mode)}";` : ""}
export function ${name}({ ${kind}, isPending, readError${kind === "invoices" ? ", locale" : ""}${hasI18n ? ", t" : ""} }: { ${kind}: readonly ${itemType}[]; isPending: boolean; readError: Error | null;${kind === "invoices" ? " locale: string;" : ""}${hasI18n ? ' t: NamespaceTranslate<"billing">;' : ""} }): React.JSX.Element {
  return ${billingHistoryCard(source, kind)};
}
`;
  }
  const i18n = nativeI18nTemplate(hasI18n, "billing", nativeI18nImportPath("mobile", mode));
  const tProp = hasI18n ? ' t: NamespaceTranslate<"billing">;' : "";
  const tArg = hasI18n ? ", t" : "";
  const status =
    kind === "subscriptions"
      ? `formatBillingSubscriptionStatus(item.status${hasI18n ? ", t" : ""})`
      : `formatBillingInvoiceStatus(item.status${hasI18n ? ", t" : ""})`;
  const empty =
    kind === "subscriptions"
      ? `<View className="gap-1"><Text className="text-sm font-medium">{${i18n.value("noSubscriptionsTitle", "No subscriptions yet")}}</Text><Text className="text-sm text-muted-foreground">{${i18n.value("noSubscriptionsDescription", "Start a checkout with any configured provider.")}}</Text></View>`
      : `<View className="gap-1"><Text className="text-sm font-medium">{${i18n.value("noInvoices", "No invoices yet.")}}</Text><Text className="text-sm text-muted-foreground">{${i18n.value("noInvoicesDescription", "Invoices will appear here when they are issued for your account.")}}</Text></View>`;
  const row =
    kind === "subscriptions"
      ? `<View key={item.id} className="gap-2 border-b border-border py-3">
        <View className="flex-row flex-wrap items-start justify-between gap-2"><Text className="text-sm font-semibold capitalize">{item.provider}</Text><Badge variant={["past_due", "unpaid", "incomplete", "expired"].includes(item.status) ? "destructive" : "outline"}>{${status}}</Badge></View>
        {item.currentPeriodEnd ? <Text className="text-xs text-muted-foreground">{${hasI18n ? 't("renews", { date: formatDate(item.currentPeriodEnd) })' : '"Renews " + formatDate(item.currentPeriodEnd)'}}</Text> : null}
      </View>`
      : `<View key={item.id} className="gap-2 border-b border-border py-3">
        <View className="flex-row flex-wrap items-baseline justify-between gap-2"><Text className="text-base font-semibold tabular-nums">{formatBillingInvoiceAmount(item, locale)}</Text><Badge variant={item.paid ? "secondary" : "destructive"}>{${status}}</Badge></View>
        <Text className="text-xs text-muted-foreground">{item.provider}</Text>
      </View>`;
  return `import type * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { Text } from "@/components/ui/text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import type { ${itemType} } from "../model";
import { ${kind === "invoices" ? "formatBillingInvoiceStatus" : "formatBillingSubscriptionStatus"} } from "../status-labels";
${kind === "invoices" ? `import { formatBillingInvoiceAmount } from "@/lib/billing-money";` : ""}
${hasI18n ? `import type { NamespaceTranslate } from "${nativeI18nImportPath("mobile", mode)}";` : ""}
export function ${name}({ ${kind}, isPending, readError, locale, onRetry${tArg} }: { ${kind}: readonly ${itemType}[]; isPending: boolean; readError: Error | null; locale: string; onRetry: () => void;${tProp} }): React.JSX.Element {
  const formatDate = (value: string): string => { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(locale); };
  return <CardContent className="gap-2">
    {readError ? <Alert variant="destructive" accessibilityRole="alert"><AlertDescription>{${i18n.value("dataUnavailable", "Billing data is unavailable")}}</AlertDescription><Button variant="outline" size="sm" className="self-start" onPress={onRetry}><Text>{${i18n.value("refresh", "Refresh")}}</Text></Button></Alert> : null}
    {isPending ? <View className="flex-row items-center gap-2" accessibilityLabel={${kind === "subscriptions" ? i18n.value("loadingSubscriptions", "Loading subscriptions") : i18n.value("invoices", "Invoices")}}><ActivityIndicator /><Text className="text-sm text-muted-foreground">{${kind === "subscriptions" ? i18n.value("loadingSubscriptions", "Loading subscriptions") : i18n.value("invoices", "Invoices")}}</Text></View>
      : ${kind}.length === 0 ? readError ? null : ${empty}
      : ${kind}.map((item) => ${row})}
  </CardContent>;
}
`;
}
