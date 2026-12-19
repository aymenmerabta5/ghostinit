export function polarBenefitsContent(hookImportPath: string): string {
  return `"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { CopyIcon } from "../icons";
import { useSurfaceTranslations } from "@/lib/translations";
import type { LicenseKey, UsageEvent } from "${hookImportPath}";

interface PolarBenefitsProps {
  readonly licenseKey: LicenseKey | null;
  readonly usageEvents: readonly UsageEvent[];
  readonly copyText: (value: string) => Promise<void>;
}

function EmptyWell({ title, description }: { title: string; description: string }): React.JSX.Element {
  return <div className="flex flex-col gap-1 rounded-md border border-dashed border-border/70 px-3 py-4"><p className="text-sm font-medium">{title}</p><p className="text-[0.8125rem] leading-5 text-muted-foreground">{description}</p></div>;
}

export function PolarBenefits({ licenseKey, usageEvents, copyText }: PolarBenefitsProps): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const totalCredits = usageEvents.reduce((total, event) => total + (event.credits ?? 0), 0);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border/70 bg-muted/20 p-4">
        <div className="flex flex-col gap-1"><h3 className="text-base font-semibold tracking-[-0.015em]">{t("licenseKey")}</h3><p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("licenseDescription")}</p></div>
        {licenseKey ? (
          <div className="flex flex-col gap-3">
            <Field>
              <FieldLabel className="sr-only" htmlFor="polar-license-key">{t("licenseKey")}</FieldLabel>
              <InputGroup>
                <InputGroupInput id="polar-license-key" readOnly value={licenseKey.key} className="font-mono text-xs" />
                <InputGroupAddon><Button size="sm" variant="outline" onClick={() => void copyText(licenseKey.key)}><CopyIcon data-icon="inline-start" />{t("copy")}</Button></InputGroupAddon>
              </InputGroup>
            </Field>
            <div className="flex flex-wrap gap-2"><Badge variant="secondary">{licenseKey.status}</Badge><Badge variant="outline">{licenseKey.provider}</Badge></div>
          </div>
        ) : <EmptyWell title={t("noLicenseTitle")} description={t("noLicenseDescription")} />}
      </section>
      <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border/70 bg-muted/20 p-4">
        <div className="flex flex-col gap-1"><h3 className="text-base font-semibold tracking-[-0.015em]">{t("usageMeter")}</h3><p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("usageDescription")}</p></div>
        <div className="flex items-baseline gap-2"><span className="text-lg font-semibold tabular-nums">{totalCredits}</span><span className="text-xs text-muted-foreground">{t("creditsTotal")}</span></div>
        {usageEvents.length === 0 ? <EmptyWell title={t("noUsageTitle")} description={t("noUsageDescription")} /> : <div className="flex flex-wrap gap-1.5">{usageEvents.slice(0, 12).map((event) => <Badge key={event.id} variant="outline" className="font-mono text-[0.6875rem] leading-4">{event.name}:{event.credits}</Badge>)}</div>}
      </section>
    </div>
  );
}
`;
}
