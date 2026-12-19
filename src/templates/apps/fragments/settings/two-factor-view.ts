export function twoFactorViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { TwoFactorSettings } from "../use-two-factor-settings";
export function TwoFactorView({ model }: { model: TwoFactorSettings }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const { backupCodes, disableForm, enabled, enableForm, error, totpUri, verifyForm } = model;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("twoFactor.title")}</h2>
          <Badge variant={enabled ? "secondary" : "outline"}>
            {enabled ? t("twoFactor.enabled") : t("twoFactor.disabled")}
          </Badge>
        </div>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("twoFactor.description")}</p>
      </header>
      {error ? <Alert variant="destructive"><AlertTitle>{t("twoFactor.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      {enabled ? (
        <div className="flex flex-col gap-4">
          <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("twoFactor.enabledDescription")}</p>
          <disableForm.AppForm><Form form={disableForm} className="flex flex-col gap-4">
            <FieldGroup><disableForm.AppField name="password">{(field) => <field.PasswordField label={t("twoFactor.passwordLabel")} autoComplete="current-password" required />}</disableForm.AppField></FieldGroup>
            <disableForm.SubmitButton className="w-auto self-start" variant="destructive" pendingLabel={t("twoFactor.disabling")}>{t("twoFactor.disable")}</disableForm.SubmitButton>
          </Form></disableForm.AppForm>
        </div>
      ) : !totpUri ? (
        <enableForm.AppForm><Form form={enableForm} className="flex flex-col gap-4">
          <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("twoFactor.enableDescription")}</p>
          <FieldGroup><enableForm.AppField name="password">{(field) => <field.PasswordField label={t("twoFactor.passwordLabel")} autoComplete="current-password" required />}</enableForm.AppField></FieldGroup>
          <enableForm.SubmitButton className="w-auto self-start" pendingLabel={t("twoFactor.preparing")}>{t("twoFactor.enable")}</enableForm.SubmitButton>
        </Form></enableForm.AppForm>
      ) : (
        <verifyForm.AppForm><Form form={verifyForm} className="flex flex-col gap-5">
          <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("twoFactor.scanDescription")}</p>
          <div className="flex flex-col gap-2 rounded-md border border-border/70 bg-muted/30 p-3">
            <p className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{t("twoFactor.setupUriLabel")}</p>
            <code dir="ltr" className="break-all font-mono text-xs leading-5">{totpUri}</code>
          </div>
          {backupCodes ? <div className="flex flex-col gap-2 rounded-md border border-border/70 bg-muted/30 p-3">
            <p className="text-sm font-medium">{t("twoFactor.backupCodesTitle")}</p>
            <pre dir="ltr" className="whitespace-pre-wrap font-mono text-xs leading-5">{backupCodes.join("\\n")}</pre>
            <p className="max-w-[60ch] text-xs leading-5 text-muted-foreground">{t("twoFactor.backupCodesDescription")}</p>
          </div> : null}
          <FieldGroup><verifyForm.AppField name="code">{(field) => <field.OtpField label={t("twoFactor.codeLabel")} description={t("twoFactor.codeDescription")} placeholder="000000" required length={6} />}</verifyForm.AppField></FieldGroup>
          <verifyForm.SubmitButton className="w-auto self-start" pendingLabel={t("twoFactor.verifying")}>{t("twoFactor.verify")}</verifyForm.SubmitButton>
        </Form></verifyForm.AppForm>
      )}
    </section>
  );
}
`;
}
