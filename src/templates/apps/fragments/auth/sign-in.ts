import type { RouterType } from "./imports.js";
import { authRouteContent } from "./feature-routes.js";

/** Route/page orchestrator. The stateful form is emitted as a focused sibling component. */
export function signInPageContent(router: RouterType, _hasEmail = true): string {
  return authRouteContent(router, "sign-in", "SignInScreen");
}

export function signInFormContent(router: RouterType, hasEmail = true, _hasPasskey = true): string {
  const isTanstack = router === "tanstack";
  if (!hasEmail) {
    const homeImport = isTanstack
      ? `import { Link } from "@tanstack/react-router";`
      : `import Link from "next/link";`;
    const homeLink = isTanstack
      ? '<Link to="/" className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("signIn.backHome")}</Link>'
      : '<Link href="/" className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("signIn.backHome")}</Link>';
    return `"use client";

import type * as React from "react";
${homeImport}
import { SignInMethods } from "./sign-in-methods.js";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import type { SignInFormState } from "../types";

export function SignInForm({ state }: { state: SignInFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { methods } = state;
  return (
    <Card className="border border-border/80 bg-card p-0 shadow-surface">
      <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
        <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("signIn.title")}</CardTitle>
        <CardDescription className="max-w-[46ch] text-sm leading-6">{t("signIn.emailDisabled")}</CardDescription>
      </CardHeader>
      <div aria-hidden="true" className="ui-spectral mx-6 h-px sm:mx-8" />
      <CardContent className="flex flex-col gap-6 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
        <SignInMethods state={methods} showDivider={false} />
      </CardContent>
      <CardFooter className="justify-center border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">${homeLink}</CardFooter>
    </Card>
  );
}
`;
  }
  const routerImport = isTanstack
    ? 'import { Link } from "@tanstack/react-router";'
    : `import Link from "next/link";`;
  const forgotLink = !hasEmail
    ? ""
    : isTanstack
      ? `<Link to="/auth/forgot-password" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{t("signIn.forgotPassword")}</Link>`
      : `<Link href="/auth/forgot-password" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{t("signIn.forgotPassword")}</Link>`;
  const createAccountLink = isTanstack
    ? `<Link to="/auth/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">{t("signIn.createAccountLink")}</Link>`
    : `<Link href="/auth/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">{t("signIn.createAccountLink")}</Link>`;
  return `"use client";

import type * as React from "react";
${routerImport}
import { SignInMethods } from "./sign-in-methods.js";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { SignInFormState } from "../types";

export function SignInForm({ state }: { state: SignInFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { form, error, methods } = state;
  return (
    <Card className="border border-border/80 bg-card p-0 shadow-surface">
      <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
        <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("signIn.title")}</CardTitle>
        <CardDescription className="max-w-[46ch] text-sm leading-6">{t("signIn.description")}</CardDescription>
      </CardHeader>
      <div aria-hidden="true" className="ui-spectral mx-6 h-px sm:mx-8" />
      <CardContent className="flex flex-col gap-6 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
        {error ? <Alert variant="destructive"><AlertTitle>{t("signIn.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-5">
            <FieldGroup className="gap-5">
              <form.AppField name="email">
                {(field) => <field.TextField type="email" label={t("signIn.emailLabel")} description={t("signIn.emailDescription")} placeholder={t("signIn.emailPlaceholder")} autoComplete="email" required />}
              </form.AppField>
              <form.AppField name="password">
                {(field) => <field.PasswordField label={t("signIn.passwordLabel")} description={t("signIn.passwordDescription")} autoComplete="current-password" required minLength={8} maxLength={64} />}
              </form.AppField>
            </FieldGroup>
            ${forgotLink ? `<div className="flex justify-end">${forgotLink}</div>` : ""}
            <form.SubmitButton size="lg" className="w-full" disabled={methods.pending} pendingLabel={t("signIn.submitting")}>{t("signIn.submit")}</form.SubmitButton>
          </Form>
        </form.AppForm>
        <SignInMethods state={methods} />
      </CardContent>
      <CardFooter className="justify-center gap-1.5 border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">
        <span className="text-muted-foreground">{t("signIn.createAccountPrompt")}</span>${createAccountLink}
      </CardFooter>
    </Card>
  );
}
`;
}
