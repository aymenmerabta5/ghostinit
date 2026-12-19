import { file, type TemplateFile } from "../../../shared.js";
import type { RouterType } from "./imports.js";
import { identityPureClientFiles } from "./client-validation.js";
import { authOAuthButtonsContent } from "./controls.js";
import { signInFormContent } from "./sign-in.js";
import { signUpFormContent } from "./sign-up.js";
import { signInMethodsContent } from "./sign-in-methods.js";
import { twoFactorFormContent } from "./two-factor.js";
import {
  authFeatureTypesContent,
  authScreenContent,
  recoveryScreenContent,
} from "./feature-routes.js";
import {
  authIntentHookContent,
  authMethodsHookContent,
  authMutationsContent,
  authNavigationHookContent,
} from "./feature-actions.js";
import {
  signInFormHookContent,
  signUpFormHookContent,
  twoFactorFormHookContent,
} from "./form-workflows.js";
import {
  emailFlowHookContent,
  forgotPasswordHookContent,
  resetPasswordHookContent,
} from "./recovery-workflows.js";
import { forgotPasswordViewContent } from "../recovery/forgot-password.js";
import { resetPasswordFormContent } from "../recovery/reset-password-form.js";
import { emailFlowViewContent } from "../recovery/email-flows.js";

export interface AuthFeatureOptions {
  router: RouterType;
  sourceRoot?: string;
  hasEmail: boolean;
  hasPasskey: boolean;
  includePureClientFiles?: boolean;
}

export function authFeatureFiles({
  router,
  sourceRoot = "apps/web/src",
  hasEmail,
  hasPasskey,
  includePureClientFiles = true,
}: AuthFeatureOptions): TemplateFile[] {
  const base = sourceRoot + "/features/auth";
  const files: TemplateFile[] = [
    ...(includePureClientFiles ? identityPureClientFiles(sourceRoot) : []),
    file(base + "/mutations.ts", authMutationsContent(hasEmail, hasPasskey)),
    file(base + "/types.ts", authFeatureTypesContent(hasEmail)),
    file(base + "/use-auth-intent.ts", authIntentHookContent()),
    file(base + "/use-auth-methods.ts", authMethodsHookContent(hasPasskey)),
    file(base + "/use-auth-navigation.ts", authNavigationHookContent(router, hasEmail)),
    file(base + "/use-sign-in-form.ts", signInFormHookContent(hasEmail)),
    file(base + "/use-sign-up-form.ts", signUpFormHookContent(hasEmail)),
    file(base + "/sign-in-screen.tsx", authScreenContent(router, "sign-in")),
    file(base + "/sign-up-screen.tsx", authScreenContent(router, "sign-up")),
    file(base + "/components/oauth-buttons.tsx", authOAuthButtonsContent()),
    file(base + "/components/sign-in-methods.tsx", signInMethodsContent(router, hasPasskey)),
    file(base + "/components/sign-in-form.tsx", signInFormContent(router, hasEmail, hasPasskey)),
    file(base + "/components/sign-up-form.tsx", signUpFormContent(router, hasEmail)),
  ];
  if (hasEmail)
    files.push(
      file(base + "/two-factor-screen.tsx", authScreenContent(router, "two-factor")),
      file(base + "/use-two-factor-form.ts", twoFactorFormHookContent()),
      file(base + "/components/two-factor-form.tsx", twoFactorFormContent(router)),
      file(base + "/use-forgot-password-form.ts", forgotPasswordHookContent()),
      file(base + "/use-reset-password-form.ts", resetPasswordHookContent()),
      file(base + "/use-email-flow-form.ts", emailFlowHookContent()),
      file(base + "/forgot-password-screen.tsx", recoveryScreenContent("forgot-password")),
      file(base + "/reset-password-screen.tsx", recoveryScreenContent("reset-password")),
      file(base + "/magic-link-screen.tsx", recoveryScreenContent("magic-link")),
      file(base + "/verify-email-screen.tsx", recoveryScreenContent("verify-email")),
      file(base + "/components/forgot-password-form.tsx", forgotPasswordViewContent(router)),
      file(base + "/components/reset-password-form.tsx", resetPasswordFormContent(router)),
      file(base + "/components/reset-password-loading.tsx", resetPasswordLoadingContent()),
      file(base + "/components/magic-link-form.tsx", emailFlowViewContent("magic-link", router)),
      file(
        base + "/components/verify-email-form.tsx",
        emailFlowViewContent("verify-email", router),
      ),
    );
  return files;
}

function resetPasswordLoadingContent(): string {
  return `"use client";
import type * as React from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurfaceTranslations } from "@/lib/translations";
export function ResetPasswordLoadingView(): React.JSX.Element {
  const t = useSurfaceTranslations("recovery");
  return (
    <main className="relative isolate flex min-h-[calc(100svh-4rem)] items-center justify-center overflow-hidden bg-background px-5 py-10 sm:px-8 sm:py-16">
      <div aria-hidden="true" className="ui-grid-field ui-grid-field-fade pointer-events-none absolute inset-0 -z-10" />
      <div className="w-full max-w-[27.5rem]" role="status" aria-busy={true} aria-live="polite">
        <Card className="border border-border/80 bg-card p-0 shadow-surface">
          <CardHeader className="gap-2.5 px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
            <CardTitle as="h1" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t("resetPassword.title")}</CardTitle>
            <CardDescription className="max-w-[46ch] text-sm leading-6">{t("resetPassword.loading")}</CardDescription>
          </CardHeader>
          <div aria-hidden="true" className="ui-rule mx-6 sm:mx-8" />
          <CardContent className="flex flex-col gap-6 px-6 pt-6 pb-7 sm:px-8 sm:pt-6 sm:pb-8" aria-hidden="true">
            <div className="flex flex-col gap-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-full" /></div>
            <div className="flex flex-col gap-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-10 w-full" /></div>
            <Skeleton className="h-11 w-full" />
          </CardContent>
          <CardFooter className="justify-center border-t border-border/70 px-6 py-4 sm:px-8 sm:py-4" aria-hidden="true">
            <Skeleton className="h-4 w-28" />
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
`;
}
