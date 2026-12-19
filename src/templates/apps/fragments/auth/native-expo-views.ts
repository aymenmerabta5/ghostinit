/** React Native presenters share portable form workflows, never DOM controls. */
export function expoAuthFrameContent(): string {
  return `import type * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrandWordmark } from "@/components/brand-wordmark";
import { Text } from "@/components/ui/text";
export function AuthFrame({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer?: React.ReactNode }): React.JSX.Element {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow justify-center px-5 pb-10 pt-8" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <View className="w-full max-w-[32rem] self-center gap-8">
            <View className="gap-4">
              <BrandWordmark />
              <View className="gap-2">
                <Text accessibilityRole="header" className="text-[2rem] font-semibold leading-tight tracking-[-0.03em] text-foreground">{title}</Text>
                <Text className="text-base leading-6 text-muted-foreground">{description}</Text>
              </View>
              <View className="h-px w-12 bg-primary" />
            </View>
            <View className="gap-5">{children}</View>
            {footer ? <View className="gap-2 border-t border-border pt-5">{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
`;
}

function baseImports(state: string): string {
  return `import type * as React from "react";
import { View } from "react-native";
import { Link } from "expo-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useSurfaceTranslations } from "@/lib/translations";
import { AuthFrame } from "./auth-frame";
import { NativeFormField as AuthTextField } from "@/components/form-fields/native-field";
import type { ${state} } from "../types";
`;
}

export function expoCredentialFormContent(kind: "sign-in" | "sign-up", hasEmail: boolean): string {
  const name = kind === "sign-in" ? "SignIn" : "SignUp";
  const key = kind === "sign-in" ? "signIn" : "signUp";
  const fields = [...(kind === "sign-up" ? ["name"] : []), "email", "password"];
  const oauth = (pending: string) =>
    `<View className="gap-2"><Button variant="outline" disabled={${pending} || methods.pending} onPress={() => void methods.onOAuth("google")}><Text>{t("${key}.oauthGoogle")}</Text></Button><Button variant="outline" disabled={${pending} || methods.pending} onPress={() => void methods.onOAuth("github")}><Text>{t("${key}.oauthGitHub")}</Text></Button></View>`;
  const fieldExtras: Record<string, string> = {
    name: " maxLength={50}",
    email: ' keyboardType="email-address" autoCapitalize="none"',
    password: " secureTextEntry maxLength={64}",
  };
  const footer =
    kind === "sign-in"
      ? `<View className="gap-2"><View className="flex-row flex-wrap items-center justify-between gap-2"><Text className="text-sm text-muted-foreground">{t("signIn.createAccountPrompt")}</Text><Link href="/auth/sign-up" asChild><Button variant="link" size="sm"><Text>{t("signIn.createAccountLink")}</Text></Button></Link></View><Link href="/" asChild><Button variant="ghost" size="sm" className="self-start"><Text>{t("signIn.backHome")}</Text></Button></Link></View>`
      : `<View className="gap-2"><View className="flex-row flex-wrap items-center justify-between gap-2"><Text className="text-sm text-muted-foreground">{t("signUp.signInPrompt")}</Text><Link href="/auth/sign-in" asChild><Button variant="link" size="sm"><Text>{t("signUp.signInLink")}</Text></Button></Link></View><Text className="text-xs leading-5 text-muted-foreground">{t("signUp.termsPrefix")} {t("signUp.securityNote")}</Text></View>`;
  const helpers =
    kind === "sign-in"
      ? `<View className="flex-row flex-wrap justify-between gap-2"><Link href="/auth/forgot-password" asChild><Button variant="ghost" size="sm"><Text>{t("signIn.forgotPassword")}</Text></Button></Link><Link href="/auth/magic-link" asChild><Button variant="ghost" size="sm"><Text>{t("signIn.magicLink")}</Text></Button></Link><Link href="/auth/verify-email" asChild><Button variant="ghost" size="sm"><Text>{t("signIn.verifyEmail")}</Text></Button></Link></View>`
      : "";
  return `${baseImports(`${name}FormState`)}
export function ${name}Form({ state }: { state: ${name}FormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { methods${hasEmail ? ", form" : ""} } = state;
  const error = ${kind === "sign-in" && !hasEmail ? "methods.error" : "state.error ?? methods.error"};
  return <AuthFrame title={t("${key}.title")} description={t("${key}.${hasEmail ? "description" : "emailDisabled"}")} footer={${footer}}>
    {error ? <Alert accessibilityRole="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
    ${
      hasEmail
        ? `<form.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-5">
      ${oauth("pending")}
      <View className="flex-row items-center gap-3"><View className="h-px flex-1 bg-border" /><Text className="text-xs text-muted-foreground">{t("${key}.or")}</Text><View className="h-px flex-1 bg-border" /></View>
      <View className="gap-3">${fields.map((field) => `<form.Field name="${field}">{(input) => <AuthTextField label={t("${key}.${field}Label")} value={input.state.value} onChange={input.handleChange} onBlur={input.handleBlur} errors={input.state.meta.errors} disabled={pending || methods.pending}${fieldExtras[field] ?? ""} />}</form.Field>`).join("\n      ")}</View>
      <Button size="lg" isLoading={pending || methods.pending} disabled={pending || methods.pending} onPress={() => void form.handleSubmit()}><Text>{t("${key}.submit")}</Text></Button>
      ${helpers}
    </View>}</form.Subscribe>`
        : oauth("false")
    }
  </AuthFrame>;
}
`.replace(
    hasEmail
      ? "__not-present__"
      : 'import { NativeFormField as AuthTextField } from "@/components/form-fields/native-field";\n',
    "",
  );
}

export function expoChallengeFormContent(): string {
  return `${baseImports("TwoFactorFormState")}import { Input } from "@/components/ui/input";
export function TwoFactorForm({ state, totpUri }: { state: TwoFactorFormState; totpUri: string }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { form } = state;
  return <AuthFrame title={t("twoFactor.title")} description={t(state.useBackupCode ? "twoFactor.backupCodeDescription" : "twoFactor.description")} footer={<Link href="/auth/sign-in" asChild><Button variant="ghost" size="sm" className="self-start"><Text>{t("twoFactor.backSignIn")}</Text></Button></Link>}>
    {state.error ? <Alert variant="destructive" accessibilityRole="alert"><AlertDescription>{state.error}</AlertDescription></Alert> : null}
    {totpUri ? <View className="gap-1 rounded-md border border-border bg-muted/40 p-3"><Text className="text-xs font-medium text-muted-foreground">{t("twoFactor.setupUriLabel")}</Text><Input editable={false} value={totpUri} className="font-mono text-xs" accessibilityLabel={t("twoFactor.setupUriLabel")} /></View> : null}
    <form.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-4"><form.Field name="code">{(field) => <AuthTextField label={t(state.useBackupCode ? "twoFactor.backupCodeLabel" : "twoFactor.codeLabel")} description={state.useBackupCode ? undefined : t("twoFactor.codeDescription")} value={field.state.value} onChange={(value) => field.handleChange(state.useBackupCode ? value : value.replace(/[^0-9]/g, "").slice(0, 6))} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} keyboardType={state.useBackupCode ? "default" : "number-pad"} maxLength={state.useBackupCode ? undefined : 6} autoCapitalize="none" />}</form.Field><Button size="lg" isLoading={pending} disabled={pending} onPress={() => void form.handleSubmit()}><Text>{t("twoFactor.submit")}</Text></Button>{!totpUri ? <Button variant="ghost" disabled={pending} onPress={state.toggleMethod}><Text>{t(state.useBackupCode ? "twoFactor.useAuthenticatorCode" : "twoFactor.useBackupCode")}</Text></Button> : null}</View>}</form.Subscribe>
  </AuthFrame>;
}
`;
}

export function expoForgotFormContent(): string {
  return `${baseImports("ForgotPasswordFormState")}
export function ForgotPasswordForm({ state }: { state: ForgotPasswordFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("recovery");
  const { form } = state;
  return <AuthFrame title={t("forgotPassword.title")} description={t("forgotPassword.description")} footer={<Link href="/auth/sign-in" asChild><Button variant="ghost" size="sm" className="self-start"><Text>{t("forgotPassword.backSignIn")}</Text></Button></Link>}>
    {state.error ? <Alert variant="destructive" accessibilityRole="alert"><AlertDescription>{state.error}</AlertDescription></Alert> : null}
    {state.success ? <Alert accessibilityRole="alert"><AlertDescription>{t("forgotPassword.successMessage")}</AlertDescription></Alert> : null}
    <form.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-4"><form.Field name="email">{(field) => <AuthTextField label={t("forgotPassword.emailLabel")} value={field.state.value} onChange={field.handleChange} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} keyboardType="email-address" autoCapitalize="none" />}</form.Field><Button size="lg" isLoading={pending} disabled={pending} onPress={() => void form.handleSubmit()}><Text>{t("forgotPassword.submit")}</Text></Button></View>}</form.Subscribe>
  </AuthFrame>;
}
`;
}

export function expoResetFormContent(): string {
  return `${baseImports("ResetPasswordFormState")}
export function ResetPasswordForm({ state }: { state: ResetPasswordFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("recovery");
  const { form } = state;
  return <AuthFrame title={t("resetPassword.title")} description={t("resetPassword.description")} footer={<Link href="/auth/sign-in" asChild><Button variant="ghost" size="sm" className="self-start"><Text>{t("resetPassword.backSignIn")}</Text></Button></Link>}>
    {state.error ? <Alert variant="destructive" accessibilityRole="alert"><AlertDescription>{state.error}</AlertDescription></Alert> : null}
    {!state.token ? <Link href="/auth/forgot-password" asChild><Button variant="outline"><Text>{t("resetPassword.requestNewLink")}</Text></Button></Link> : <form.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-4"><form.Field name="newPassword">{(field) => <AuthTextField label={t("resetPassword.newPasswordLabel")} value={field.state.value} onChange={field.handleChange} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} secureTextEntry maxLength={64} />}</form.Field><form.Field name="confirmPassword">{(field) => <AuthTextField label={t("resetPassword.confirmPasswordLabel")} value={field.state.value} onChange={field.handleChange} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} secureTextEntry maxLength={64} />}</form.Field><Button size="lg" isLoading={pending} disabled={pending} onPress={() => void form.handleSubmit()}><Text>{t("resetPassword.submit")}</Text></Button></View>}</form.Subscribe>}
  </AuthFrame>;
}
`;
}

export function expoEmailFormContent(kind: "magic-link" | "verify-email"): string {
  const key = kind === "magic-link" ? "magicLink" : "verifyEmail";
  return `${baseImports("EmailFlowFormState")}
export function EmailFlowForm({ state }: { state: EmailFlowFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("auth");
  const { requestForm, codeForm, email, error, sendCount, resend, changeEmail } = state;
  return <AuthFrame title={t(email ? "emailFlow.codeTitle" : "emailFlow.${key}.title")} description={t(email ? "emailFlow.codeDescription" : "emailFlow.${key}.description")} footer={<Link href="/auth/sign-in" asChild><Button variant="ghost" size="sm" className="self-start"><Text>{t("emailFlow.backSignIn")}</Text></Button></Link>}>
    {error ? <Alert variant="destructive" accessibilityRole="alert"><AlertDescription>{error}</AlertDescription></Alert> : null}
    {sendCount > 0 ? <Alert accessibilityRole="alert"><AlertDescription>{sendCount > 1 ? t("emailFlow.codeResent") : t("emailFlow.codeSent")}</AlertDescription></Alert> : null}
    {email ? <codeForm.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-4"><codeForm.Field name="code">{(field) => <AuthTextField label={t("emailFlow.codeLabel")} value={field.state.value} onChange={(value) => field.handleChange(value.replace(/[^0-9]/g, "").slice(0, 6))} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} keyboardType="number-pad" maxLength={6} />}</codeForm.Field><Button size="lg" isLoading={pending} disabled={pending} onPress={() => void codeForm.handleSubmit()}><Text>{t("emailFlow.verifyCode")}</Text></Button><View className="flex-row flex-wrap justify-between gap-2"><Button variant="ghost" disabled={pending} onPress={() => void resend()}><Text>{t("emailFlow.resend")}</Text></Button><Button variant="ghost" disabled={pending} onPress={changeEmail}><Text>{t("emailFlow.changeEmail")}</Text></Button></View></View>}</codeForm.Subscribe> : <requestForm.Subscribe selector={(value) => value.isSubmitting}>{(pending) => <View className="gap-4"><requestForm.Field name="email">{(field) => <AuthTextField label={t("emailFlow.emailLabel")} value={field.state.value} onChange={field.handleChange} onBlur={field.handleBlur} errors={field.state.meta.errors} disabled={pending} keyboardType="email-address" autoCapitalize="none" />}</requestForm.Field><Button size="lg" isLoading={pending} disabled={pending} onPress={() => void requestForm.handleSubmit()}><Text>{t("emailFlow.sendCode")}</Text></Button></View>}</requestForm.Subscribe>}
  </AuthFrame>;
}
`;
}
