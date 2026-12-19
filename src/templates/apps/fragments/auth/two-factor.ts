import type { RouterType } from "./imports.js";
import { authRouteContent } from "./feature-routes.js";

export function twoFactorPageContent(router: RouterType): string {
  return authRouteContent(router, "2fa", "TwoFactorScreen");
}

export function twoFactorFormContent(router: RouterType): string {
  const isTanstack = router === "tanstack";
  const routerImport = isTanstack
    ? `import { Link } from "@tanstack/react-router";`
    : `import Link from "next/link";`;
  const imports = `"use client";
import type * as React from "react";
${routerImport}
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { TwoFactorFormState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";`;
  const footer = isTanstack
    ? `<Link to="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("twoFactor.backSignIn")}</Link>`
    : `<Link href="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("twoFactor.backSignIn")}</Link>`;

  return `${imports}

export function TwoFactorForm({ state }: { state: TwoFactorFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { form, error, useBackupCode, toggleMethod } = state;
  return (
    <Card className="ui-frame border border-border/80 bg-card p-0 shadow-surface">
      <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="secondary">{t("twoFactor.badge")}</Badge>
          <span className="text-xs leading-5 text-muted-foreground">{t("twoFactor.securitySummary")}</span>
        </div>
        <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("twoFactor.title")}</CardTitle>
        <CardDescription className="max-w-[46ch] text-sm leading-6">{t(useBackupCode ? "twoFactor.backupCodeDescription" : "twoFactor.description")}</CardDescription>
      </CardHeader>
      <div aria-hidden="true" className="ui-spectral mx-6 h-px sm:mx-8" />
      <CardContent className="flex flex-col gap-5 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
        {error ? <Alert variant="destructive"><AlertTitle>{t("twoFactor.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-5">
            <FieldGroup className="gap-5">
              <form.AppField name="code">
                {(field) => useBackupCode
                  ? <field.TextField label={t("twoFactor.backupCodeLabel")} description={t("twoFactor.backupCodeDescription")} autoComplete="one-time-code" required />
                  : <field.OtpField label={t("twoFactor.codeLabel")} description={t("twoFactor.codeDescription")} placeholder={t("twoFactor.codePlaceholder")} required length={6} />}
              </form.AppField>
              <form.AppField name="trustDevice">
                {(field) => <field.CheckboxField label={t("twoFactor.trustDeviceLabel")} description={t("twoFactor.trustDeviceDescription")} />}
              </form.AppField>
            </FieldGroup>
            <form.SubmitButton size="lg" className="w-full" pendingLabel={t("twoFactor.verifying")}>{t("twoFactor.submit")}</form.SubmitButton>
          </Form>
        </form.AppForm>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => <Button className="w-full" variant="ghost" disabled={isSubmitting} onClick={toggleMethod}>{t(useBackupCode ? "twoFactor.useAuthenticatorCode" : "twoFactor.useBackupCode")}</Button>}
        </form.Subscribe>
      </CardContent>
      <CardFooter className="justify-center border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">${footer}</CardFooter>
    </Card>
  );
}
`;
}
