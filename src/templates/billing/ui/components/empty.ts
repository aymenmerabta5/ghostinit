export function billingEmptyContent(): string {
  return `"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CreditCardIcon, PlusIcon } from "./icons";
import { useSurfaceTranslations } from "@/lib/translations";
export function BillingEmpty(): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  return (
    <Empty className="ui-halo py-12 sm:py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon"><CreditCardIcon className="size-5" /></EmptyMedia>
        <EmptyTitle className="tracking-[-0.02em]">{t("noBillingTitle")}</EmptyTitle>
        <EmptyDescription className="max-w-[52ch] leading-6">{t("noBillingDescription")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button render={<a href="https://github.com/ghostinit/ghostinit#billing" target="_blank" rel="noreferrer" />} nativeButton={false}><PlusIcon data-icon="inline-start" />{t("addProvider")}</Button>
        <p className="max-w-[46ch] text-xs leading-5 text-muted-foreground">{t("securityNote")}</p>
      </EmptyContent>
    </Empty>
  );
}
`;
}
