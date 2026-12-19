import type { RouterType } from "./imports.js";
import { authRouteContent } from "./feature-routes.js";

/** Route/page orchestrator. The stateful form is emitted as a focused sibling component. */
export function signUpPageContent(router: RouterType): string {
  return authRouteContent(router, "sign-up", "SignUpScreen");
}

export function signUpFormContent(router: RouterType, hasEmail = true): string {
  const isTanstack = router === "tanstack";
  if (!hasEmail) {
    const signInImport = isTanstack
      ? 'import { Link } from "@tanstack/react-router";'
      : 'import Link from "next/link";';
    const signInLink = isTanstack
      ? '<Link to="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("signUp.signInLink")}</Link>'
      : '<Link href="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("signUp.signInLink")}</Link>';
    return `"use client";

import type * as React from "react";
${signInImport}
import { AuthOAuthButtons } from "./oauth-buttons.js";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import type { SignUpFormState } from "../types";

export function SignUpForm({ state }: { state: SignUpFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { error, methods } = state;
  return (
    <Card className="border border-border/80 bg-card p-0 shadow-surface">
      <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
        <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("signUp.title")}</CardTitle>
        <CardDescription className="max-w-[46ch] text-sm leading-6">{t("signUp.emailDisabled")}</CardDescription>
      </CardHeader>
      <div aria-hidden="true" className="ui-spectral mx-6 h-px sm:mx-8" />
      <CardContent className="flex flex-col gap-5 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
        {error ? <Alert variant="destructive"><AlertTitle>{t("signUp.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
        <AuthOAuthButtons googleLabel={t("signUp.oauthGoogle")} githubLabel={t("signUp.oauthGitHub")} separatorLabel="" onSelect={methods.onOAuth} disabled={methods.pending} />
      </CardContent>
      <CardFooter className="justify-center gap-1.5 border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">
        <span className="text-muted-foreground">{t("signUp.signInPrompt")}</span>${signInLink}
      </CardFooter>
    </Card>
  );
}
`;
  }
  const routerImport = isTanstack
    ? 'import { Link } from "@tanstack/react-router";'
    : `import Link from "next/link";`;
  const signInLink = isTanstack
    ? `<Link to="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("signUp.signInLink")}</Link>`
    : `<Link href="/auth/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">{t("signUp.signInLink")}</Link>`;

  return `"use client";

import type * as React from "react";
${routerImport}
import { AuthOAuthButtons } from "./oauth-buttons.js";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { SignUpFormState } from "../types";

export function SignUpForm({ state }: { state: SignUpFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { form, error, methods } = state;
  return (
    <Card className="border border-border/80 bg-card p-0 shadow-surface">
      <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
        <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("signUp.title")}</CardTitle>
        <CardDescription className="max-w-[46ch] text-sm leading-6">{t("signUp.description")}</CardDescription>
      </CardHeader>
      <div aria-hidden="true" className="ui-spectral mx-6 h-px sm:mx-8" />
      <CardContent className="flex flex-col gap-6 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8">
        {error ? <Alert variant="destructive"><AlertTitle>{t("signUp.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-5">
            <FieldGroup className="gap-5">
              <form.AppField name="name">
                {(field) => <field.TextField label={t("signUp.nameLabel")} description={t("signUp.nameDescription")} placeholder={t("signUp.namePlaceholder")} autoComplete="name" required maxLength={50} />}
              </form.AppField>
              <form.AppField name="email">
                {(field) => <field.TextField type="email" label={t("signUp.emailLabel")} description={t("signUp.emailDescription")} placeholder={t("signUp.emailPlaceholder")} autoComplete="email" required />}
              </form.AppField>
              <form.AppField name="password">
                {(field) => <field.PasswordField label={t("signUp.passwordLabel")} description={t("signUp.passwordDescription")} autoComplete="new-password" required minLength={8} maxLength={64} />}
              </form.AppField>
            </FieldGroup>
            <p className="rounded-md border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">{t("signUp.verificationNote")}</p>
            <form.SubmitButton size="lg" className="w-full" disabled={methods.pending} pendingLabel={t("signUp.submitting")}>{t("signUp.submit")}</form.SubmitButton>
          </Form>
        </form.AppForm>
        <AuthOAuthButtons googleLabel={t("signUp.oauthGoogle")} githubLabel={t("signUp.oauthGitHub")} separatorLabel={t("signUp.or")} onSelect={methods.onOAuth} disabled={methods.pending} />
      </CardContent>
      <CardFooter className="justify-center gap-1.5 border-t border-border/70 px-6 py-4 text-sm sm:px-8 sm:py-4">
        <span className="text-muted-foreground">{t("signUp.signInPrompt")}</span>${signInLink}
      </CardFooter>
    </Card>
  );
}
`;
}
