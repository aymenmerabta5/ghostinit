import type { BillingProviderName } from "../../../../lib/addons.js";
import { panelCapabilities } from "./provider-capabilities.js";

export function billingTabsContent(selected: BillingProviderName[]): string {
  const labelMap: Record<string, string> = {
    stripe: "providerStripe",
    chargily: "providerChargily",
    paddle: "providerPaddle",
    polar: "providerPolar",
  };
  if (selected.length === 0)
    return `"use client";\nimport * as React from "react";\nexport function BillingTabs(): React.JSX.Element | null { return null; }\n`;
  const imports = selected
    .map(
      (p) =>
        `import { ${p.charAt(0).toUpperCase() + p.slice(1)}Panel } from "./providers/${p}-panel";`,
    )
    .join("\n");
  const singleBranches = selected
    .map(
      (p) =>
        `      {only === "${p}" ? <${p.charAt(0).toUpperCase() + p.slice(1)}Panel billing={billing}${panelCapabilities(p).paymentLink ? " paymentLink={paymentLink}" : ""} /> : null}`,
    )
    .join("\n");
  const hasPaymentLink = selected.some((provider) => panelCapabilities(provider).paymentLink);
  if (selected.length === 1) {
    const isChargily = selected[0] === "chargily";
    const alertImport = isChargily
      ? 'import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";'
      : "";
    const chargilyState = isChargily
      ? '  const isChargilyAlone = only === "chargily" && list.length === 1;'
      : "";
    const chargilyAloneAlert = isChargily
      ? `      {isChargilyAlone ? (
        <Alert>
          <AlertTitle>{t("algeriaMarketTitle")}</AlertTitle>
          <AlertDescription className="max-w-[65ch]">{t("algeriaMarketDescription")}</AlertDescription>
        </Alert>
      ) : null}`
      : "";
    const translationImport = isChargily
      ? 'import { useSurfaceTranslations } from "@/lib/translations";'
      : "";
    const translationHook = isChargily ? '  const t = useSurfaceTranslations("billing");' : "";
    return `"use client";
import * as React from "react";
${alertImport}
${imports}
import type { BillingPageState } from "../types";
${translationImport}
interface BillingTabsProps { providers: string[]; billing: BillingPageState; paymentLink?: React.ReactNode; }
export function BillingTabs({ providers, billing${hasPaymentLink ? ", paymentLink" : ""} }: BillingTabsProps): React.JSX.Element {
${translationHook}
  const list = providers.length > 0 ? providers : ${JSON.stringify(selected)} as string[];
  const only = list[0];
${chargilyState}
  return (
    <div className="flex flex-col gap-6">
${chargilyAloneAlert}
${singleBranches}
    </div>
  );
}
`;
  }

  const tabsTriggers = selected
    .map(
      (p) =>
        `          <TabsTrigger value="${p}">${labelMap[p] ? `{t("${labelMap[p]}")}` : p}</TabsTrigger>`,
    )
    .join("\n");
  const tabsContents = selected
    .map(
      (p) =>
        `        <TabsContent value="${p}" className="flex flex-col gap-6">\n          <${p.charAt(0).toUpperCase() + p.slice(1)}Panel billing={billing}${panelCapabilities(p).paymentLink ? " paymentLink={paymentLink}" : ""} />\n        </TabsContent>`,
    )
    .join("\n");
  const dualAlert = `      {hasChargily && hasGlobal ? (
        <Alert className="border-primary/20 bg-primary/5">
          <AlertTitle>{t("dualMarketTitle")}</AlertTitle>
          <AlertDescription className="max-w-[65ch]">{t("dualMarketDescription", { providers: "${selected.join(", ")}" })}</AlertDescription>
        </Alert>
      ) : null}`;
  const badgeRow = `      <div className="flex flex-wrap gap-2">
        {hasChargily ? <Badge variant="outline">{t("algeriaCoverage")}</Badge> : null}
        {hasGlobal ? <Badge variant="outline">{t("globalCoverage", { providers: "${selected.filter((p) => ["stripe", "paddle", "polar"].includes(p)).join(", ")}" })}</Badge> : null}
      </div>`;

  return `"use client";
import * as React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
${imports}
import type { BillingPageState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";
interface BillingTabsProps { providers: string[]; billing: BillingPageState; paymentLink?: React.ReactNode; }
export function BillingTabs({ providers, billing${hasPaymentLink ? ", paymentLink" : ""} }: BillingTabsProps): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const list = providers.length > 0 ? providers : ${JSON.stringify(selected)} as string[];
  const hasChargily = list.includes("chargily");
  const hasGlobal = list.some((p) => ["stripe", "paddle", "polar"].includes(p));
  return (
    <div className="flex flex-col gap-5">
${dualAlert}
${badgeRow}
      <Tabs defaultValue={list[0]} className="flex flex-col gap-4">
        <TabsList className="h-auto w-full flex-wrap justify-start">
${tabsTriggers}
        </TabsList>
        <div aria-hidden className="ui-rule" />
${tabsContents}
      </Tabs>
    </div>
  );
}
`;
}
