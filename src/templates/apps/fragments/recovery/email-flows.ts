import { file, type TemplateFile } from "../../../shared.js";
import { authRouteContent } from "../auth/feature-routes.js";

type RouterType = "next" | "tanstack";

export function emailFlowViewContent(
  kind: "magic-link" | "verify-email",
  router: RouterType,
): string {
  const linkImport =
    router === "tanstack"
      ? 'import { Link } from "@tanstack/react-router";'
      : 'import Link from "next/link";';
  const homeLink =
    router === "tanstack"
      ? '<Link to="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("emailFlow.backSignIn")}</Link>'
      : '<Link href="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("emailFlow.backSignIn")}</Link>';
  const catalogKey = kind === "magic-link" ? "magicLink" : "verifyEmail";
  return `"use client";
import * as React from "react";
${linkImport}
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { EmailFlowFormState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";

export function EmailFlowView({ state }: { state: EmailFlowFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { requestForm, codeForm, email, error, sendCount, resend, changeEmail } = state;
  return (
    <main className="relative isolate flex min-h-[calc(100svh-4rem)] items-center justify-center overflow-hidden bg-background px-5 py-10 sm:px-8 sm:py-16">
      <div aria-hidden="true" className="ui-grid-field ui-grid-field-fade pointer-events-none absolute inset-0 -z-10" />
      <div className="ui-stagger w-full max-w-[27.5rem]">
        <Card className="border border-border/80 bg-card p-0 shadow-surface">
          <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
            <Badge variant="outline" className="w-fit">{t("emailFlow.kicker")}</Badge>
            <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{email ? t("emailFlow.codeTitle") : t("emailFlow.${catalogKey}.title")}</CardTitle>
            <CardDescription className="max-w-[46ch] text-sm leading-6">{email ? t("emailFlow.codeDescription") : t("emailFlow.${catalogKey}.description")}</CardDescription>
          </CardHeader>
          <div aria-hidden="true" className="ui-rule mx-6 sm:mx-8" />
          <CardContent className="flex flex-col gap-5 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
            {error ? <Alert variant="destructive"><AlertTitle>{t("emailFlow.requestErrorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
            {sendCount > 0 ? <Alert><AlertTitle>{t("emailFlow.requestedTitle")}</AlertTitle><AlertDescription>{sendCount > 1 ? t("emailFlow.codeResent") : t("emailFlow.codeSent")}</AlertDescription></Alert> : null}
            {email ? (
              <codeForm.AppForm>
                <Form form={codeForm} className="flex flex-col gap-5">
                  <FieldGroup>
                    <codeForm.AppField name="code">
                      {(field) => <field.OtpField label={t("emailFlow.codeLabel")} length={6} autoComplete="one-time-code" required />}
                    </codeForm.AppField>
                  </FieldGroup>
                  <codeForm.SubmitButton size="lg" className="w-full" pendingLabel={t("emailFlow.verifying")}>{t("emailFlow.verifyCode")}</codeForm.SubmitButton>
                  <codeForm.Subscribe selector={(value) => value.isSubmitting}>
                    {(pending) => (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => void resend()}>{t("emailFlow.resend")}</Button>
                        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={changeEmail}>{t("emailFlow.changeEmail")}</Button>
                      </div>
                    )}
                  </codeForm.Subscribe>
                </Form>
              </codeForm.AppForm>
            ) : (
              <requestForm.AppForm>
                <Form form={requestForm} className="flex flex-col gap-5">
                  <FieldGroup>
                    <requestForm.AppField name="email">
                      {(field) => <field.TextField label={t("emailFlow.emailLabel")} placeholder={t("emailFlow.emailPlaceholder")} type="email" autoComplete="email" required />}
                    </requestForm.AppField>
                  </FieldGroup>
                  <requestForm.SubmitButton size="lg" className="w-full" pendingLabel={t("emailFlow.sending")}>{t("emailFlow.sendCode")}</requestForm.SubmitButton>
                </Form>
              </requestForm.AppForm>
            )}
          </CardContent>
          <CardFooter className="justify-center border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">${homeLink}</CardFooter>
        </Card>
      </div>
    </main>
  );
}
`;
}

export function emailFlowPageContent(
  kind: "magic-link" | "verify-email",
  router: RouterType,
): string {
  return authRouteContent(
    router,
    kind,
    kind === "magic-link" ? "MagicLinkScreen" : "VerifyEmailScreen",
  );
}

export function emailFlowFiles(router: RouterType = "next"): TemplateFile[] {
  const base = router === "tanstack" ? "apps/web/src/routes/auth" : "apps/web/src/app/auth";
  return [
    file(
      router === "tanstack" ? `${base}/magic-link.tsx` : `${base}/magic-link/page.tsx`,
      emailFlowPageContent("magic-link", router),
    ),
    file(
      router === "tanstack" ? `${base}/verify-email.tsx` : `${base}/verify-email/page.tsx`,
      emailFlowPageContent("verify-email", router),
    ),
  ];
}
