import { file, type TemplateFile } from "../../../shared.js";
import type { RouterType } from "./reset-password.js";

export function resetPasswordFormContent(router: RouterType = "next"): string {
  const isTanstack = router === "tanstack";
  const routerImports = isTanstack
    ? 'import { Link } from "@tanstack/react-router";'
    : `import Link from "next/link";`;
  const fields = `<form.AppForm>
            <Form form={form} className="flex flex-col gap-5">
              <FieldGroup className="gap-5">
                <form.AppField name="newPassword">
                  {(field) => <field.PasswordField label={t("resetPassword.newPasswordLabel")} description={t("resetPassword.newPasswordDescription")} autoComplete="new-password" required minLength={8} maxLength={64} />}
                </form.AppField>
                <form.AppField name="confirmPassword">
                  {(field) => <field.PasswordField label={t("resetPassword.confirmPasswordLabel")} description={t("resetPassword.confirmPasswordDescription")} autoComplete="new-password" required minLength={8} maxLength={64} />}
                </form.AppField>
              </FieldGroup>
              <form.SubmitButton className="h-10 w-full" pendingLabel={t("resetPassword.submitting")}>{t("resetPassword.submit")}</form.SubmitButton>
            </Form>
          </form.AppForm>`;
  const nextMissingToken = `<div className="flex flex-col gap-4">
              <p className="max-w-[46ch] text-sm leading-6 text-muted-foreground">{t("resetPassword.invalidLinkDescription")}</p>
              <Button render={<Link href="/auth/forgot-password" />} nativeButton={false}>{t("resetPassword.requestNewLink")}</Button>
            </div>`;
  return `"use client";
import type * as React from "react";
import { ArrowLeft } from "lucide-react";
${routerImports}
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, ${isTanstack ? "" : "CardFooter, "}CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { ResetPasswordFormState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";

export function ResetPasswordForm({ state }: { state: ResetPasswordFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("recovery");
  const { form, token, error } = state;
${
  isTanstack
    ? `
  if (!token) {
    return (
      <Card className="w-full max-w-[27rem] overflow-hidden border border-border/80 bg-card p-0 shadow-surface">
        <CardHeader className="gap-2 px-6 pt-7 pb-6 sm:px-8 sm:pt-8"><CardTitle as="h1" className="text-3xl font-semibold tracking-tight text-balance">{t("resetPassword.invalidLinkTitle")}</CardTitle><CardDescription className="max-w-[46ch] text-[0.9375rem]">{t("resetPassword.invalidLinkDescription")}</CardDescription></CardHeader>
        <CardContent className="px-6 pb-7 sm:px-8 sm:pb-8"><Button render={<Link to="/auth/forgot-password" />} nativeButton={false}>{t("resetPassword.requestNewLink")}</Button></CardContent>
      </Card>
    );
  }
`
    : ""
}
  return (
    <div className="flex w-full max-w-[27rem] flex-col gap-6">
      ${isTanstack ? '<Link to="/" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />{t("resetPassword.backHome")}</Link>' : ""}
      <Card className="overflow-hidden border border-border/80 bg-card p-0 shadow-surface">
        <CardHeader className="gap-2 px-6 pt-7 pb-6 sm:px-8 sm:pt-8">
          <CardTitle as="h1" className="text-3xl font-semibold tracking-tight text-balance">{t("resetPassword.title")}</CardTitle>
          <CardDescription className="max-w-[46ch] text-[0.9375rem]">{t("resetPassword.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6 pb-7 sm:px-8 sm:pb-8">
          {error ? <Alert variant=${isTanstack ? '"destructive"' : '{token ? "destructive" : "default"}'}><AlertTitle>{${isTanstack ? 't("resetPassword.errorTitle")' : 'token ? t("resetPassword.errorTitle") : t("resetPassword.invalidLinkTitle")'}}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
          ${isTanstack ? fields : `{!token ? (${nextMissingToken}) : (${fields})}`}
        </CardContent>
        ${isTanstack ? "" : '<CardFooter className="justify-center border-t border-border/70 bg-muted/40 px-6 py-4 sm:px-8"><Link href="/auth/sign-in" className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"><ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />{t("resetPassword.backSignIn")}</Link></CardFooter>'}
      </Card>
    </div>
  );
}
`;
}

export function resetPasswordForm(router: RouterType = "next"): TemplateFile {
  return file(
    "apps/web/src/components/auth/reset-password-form.tsx",
    resetPasswordFormContent(router),
  );
}
