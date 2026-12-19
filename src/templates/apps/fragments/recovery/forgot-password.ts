import { file, type TemplateFile } from "../../../shared.js";
import { authRouteContent } from "../auth/feature-routes.js";

export type RouterType = "next" | "tanstack";

export function forgotPasswordViewContent(router: RouterType = "next"): string {
  const isTanstack = router === "tanstack";
  const imports = isTanstack
    ? `"use client";
import type * as React from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { ForgotPasswordFormState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";`
    : `"use client";
import type * as React from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { ForgotPasswordFormState } from "../types";
import { useSurfaceTranslations } from "@/lib/translations";`;
  const backHome = isTanstack
    ? `<Link to="/" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />{t("forgotPassword.backHome")}</Link>`
    : `<Link href="/" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />{t("forgotPassword.backHome")}</Link>`;
  const footer = isTanstack
    ? `<Link to="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("forgotPassword.backSignIn")}</Link><Link to="/auth/sign-up" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t("forgotPassword.createAccount")}</Link>`
    : `<Link href="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("forgotPassword.backSignIn")}</Link><Link href="/auth/sign-up" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t("forgotPassword.createAccount")}</Link>`;

  return `${imports}

export function ForgotPasswordView({ state }: { state: ForgotPasswordFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("recovery");
  const { form, error, success } = state;
  return (
    <main className="relative isolate flex min-h-[calc(100svh-4rem)] items-center justify-center overflow-hidden bg-background px-5 py-10 sm:px-8 sm:py-16">
      <div aria-hidden="true" className="ui-grid-field ui-grid-field-fade pointer-events-none absolute inset-0 -z-10" />
      <div className="ui-stagger flex w-full max-w-[27.5rem] flex-col gap-6">
        ${backHome}
        <Card className="border border-border/80 bg-card p-0 shadow-surface">
          <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
            <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("forgotPassword.title")}</CardTitle>
            <CardDescription className="max-w-[46ch] text-sm leading-6">{t("forgotPassword.description")}</CardDescription>
          </CardHeader>
          <div aria-hidden="true" className="ui-rule mx-6 sm:mx-8" />
          <CardContent className="flex flex-col gap-5 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
            {error ? <Alert variant="destructive"><AlertTitle>{t("forgotPassword.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
            {success ? <Alert><AlertTitle>{t("forgotPassword.successTitle")}</AlertTitle><AlertDescription>{t("forgotPassword.successMessage")}</AlertDescription></Alert> : null}
            <form.AppForm>
              <Form form={form} className="flex flex-col gap-5">
                <FieldGroup>
                  <form.AppField name="email">
                    {(field) => <field.TextField type="email" label={t("forgotPassword.emailLabel")} description={t("forgotPassword.emailDescription")} placeholder={t("forgotPassword.emailPlaceholder")} autoComplete="email" required />}
                  </form.AppField>
                </FieldGroup>
                <form.SubmitButton size="lg" className="w-full" pendingLabel={t("forgotPassword.submitting")}>{t("forgotPassword.submit")}</form.SubmitButton>
              </Form>
            </form.AppForm>
          </CardContent>
          <CardFooter className="justify-between gap-3 border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">${footer}</CardFooter>
        </Card>
      </div>
    </main>
  );
}
`;
}

export function forgotPasswordPageContent(router: RouterType = "next"): string {
  return authRouteContent(router, "forgot-password", "ForgotPasswordScreen");
}

export function forgotPasswordPage(router: RouterType = "next"): TemplateFile {
  const path =
    router === "tanstack"
      ? "apps/web/src/routes/auth/forgot-password.tsx"
      : "apps/web/src/app/auth/forgot-password/page.tsx";
  return file(path, forgotPasswordPageContent(router));
}
