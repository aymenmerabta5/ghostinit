export function billingHeaderContent(manualOnly = false): string {
  return `"use client";
import * as React from "react";
import { useSurfaceTranslations } from "@/lib/translations";
export function BillingHeader(): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  return (
    <header className="flex flex-col gap-3">
      <div aria-hidden className="ui-spectral h-px w-12" />
      <div className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("${manualOnly ? "manualDescription" : "description"}")}</p>
      </div>
    </header>
  );
}
`;
}
