export function forgotPasswordHookContent(): string {
  return `"use client";
import { useState } from "react";
import { useAppForm } from "@/components/ui/form";
import { createEmailSchema } from "@/lib/auth-validation";
import { useSurfaceTranslations } from "@/lib/translations";
import { requestPasswordReset } from "./mutations";
import { useAuthIntent } from "./use-auth-intent";

export function useForgotPasswordForm() {
  const t = useSurfaceTranslations("recovery");
  const authT = useSurfaceTranslations("auth");
  const intent = useAuthIntent();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { email: "" },
    validators: { onSubmit: createEmailSchema(authT("validation.invalidEmail")) },
    onSubmit: async ({ value }) => {
      const ticket = intent.begin(); if (!ticket) return;
      setError(null); setSuccess(false);
      try {
        const result = await requestPasswordReset(value.email);
        if (!ticket.isCurrent()) return;
        if (result.error) { setError(t("forgotPassword.genericError")); return; }
        setSuccess(true); form.reset();
      } catch { if (ticket.isCurrent()) setError(t("forgotPassword.genericError")); }
      finally { ticket.finish(); }
    },
  });
  return { form, success, error };
}
`;
}

export function resetPasswordHookContent(): string {
  return `"use client";
import { useState } from "react";
import { useAppForm } from "@/components/ui/form";
import { createResetPasswordSchema } from "@/lib/auth-validation";
import { useSurfaceTranslations } from "@/lib/translations";
import { resetPassword } from "./mutations";
import { useAuthIntent } from "./use-auth-intent";
import { useAuthNavigation } from "./use-auth-navigation";

export function useResetPasswordForm(token: string, queryError: string | null) {
  const t = useSurfaceTranslations("recovery");
  const authT = useSurfaceTranslations("auth");
  const intent = useAuthIntent();
  const navigation = useAuthNavigation();
  const linkError = queryError ? queryError === "INVALID_TOKEN" ? t("resetPassword.expiredToken") : t("resetPassword.genericError") : token ? null : t("resetPassword.missingToken");
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { newPassword: "", confirmPassword: "" },
    validators: { onSubmit: createResetPasswordSchema({ passwordRequired: authT("validation.passwordRequired"), passwordTooShort: authT("validation.passwordTooShort"), passwordTooLong: authT("validation.passwordTooLong"), passwordMismatch: t("resetPassword.passwordMismatch") }) },
    onSubmit: async ({ value }) => {
      if (!token) return;
      const ticket = intent.begin(); if (!ticket) return;
      setSubmissionError(null);
      try {
        const result = await resetPassword({ newPassword: value.newPassword, token });
        if (!ticket.isCurrent()) return;
        if (result.error) { setSubmissionError(t("resetPassword.genericError")); return; }
        await navigation.afterPasswordReset();
      } catch { if (ticket.isCurrent()) setSubmissionError(t("resetPassword.genericError")); }
      finally { ticket.finish(); }
    },
  });
  return { form, token, error: submissionError ?? linkError };
}
`;
}

export function emailFlowHookContent(): string {
  return `"use client";
import { useRef, useState } from "react";
import { useAppForm } from "@/components/ui/form";
import { createEmailSchema, createTotpSchema } from "@/lib/auth-validation";
import { useSurfaceTranslations } from "@/lib/translations";
import { requestMagicLink, requestEmailVerification, signInWithEmailOtp, verifyEmailOtp, signOut } from "./mutations";
import { useAuthIntent } from "./use-auth-intent";
import { useAuthNavigation } from "./use-auth-navigation";

export function useEmailFlowForm(kind: "magic-link" | "verify-email") {
  const t = useSurfaceTranslations("auth");
  const intent = useAuthIntent();
  const navigation = useAuthNavigation();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sendCount, setSendCount] = useState(0);
  // Bumped by changeEmail so an in-flight request for the previous address can never navigate or report.
  const attempt = useRef(0);
  const isActive = (ticket: { isCurrent(): boolean }, generation: number) => ticket.isCurrent() && generation === attempt.current;
  const requestForm = useAppForm({
    defaultValues: { email: "" },
    validators: { onSubmit: createEmailSchema(t("validation.invalidEmail")) },
    onSubmit: async ({ value }) => {
      const ticket = intent.begin(); if (!ticket) return;
      const generation = attempt.current;
      setError(null); setSendCount(0);
      try {
        const result = await (kind === "magic-link" ? requestMagicLink(value.email) : requestEmailVerification(value.email));
        if (!isActive(ticket, generation)) return;
        if (result.error) { setError(t("emailFlow.sendError")); return; }
        setEmail(value.email);
        setSendCount(1);
      } catch { if (isActive(ticket, generation)) setError(t("emailFlow.sendError")); }
      finally { ticket.finish(); }
    },
  });
  const codeForm = useAppForm({
    defaultValues: { code: "" },
    validators: { onSubmit: createTotpSchema(t("validation.codeSixDigits")) },
    onSubmit: async ({ value }) => {
      if (!email) return;
      const ticket = intent.begin(); if (!ticket) return;
      const generation = attempt.current;
      setError(null);
      try {
        const result = await (kind === "magic-link" ? signInWithEmailOtp({ email, otp: value.code }) : verifyEmailOtp({ email, otp: value.code }));
        if (!isActive(ticket, generation)) return;
        if (result.error) { setError(t("emailFlow.codeError")); return; }
        // The upstream email-code endpoints create a session without the 2FA challenge.
        // Drop it so an email code can never replace the second factor.
        const user = (result.data as { user?: { twoFactorEnabled?: boolean } } | undefined)?.user;
        if (user?.twoFactorEnabled) { await signOut(); setError(t("emailFlow.twoFactorRequired")); return; }
        navigation.dashboard();
      } catch { if (isActive(ticket, generation)) setError(t("emailFlow.codeError")); }
      finally { ticket.finish(); }
    },
  });
  async function resend() {
    if (!email) return;
    const ticket = intent.begin(); if (!ticket) return;
    const generation = attempt.current;
    setError(null);
    try {
      const result = await (kind === "magic-link" ? requestMagicLink(email) : requestEmailVerification(email));
      if (!isActive(ticket, generation)) return;
      if (result.error) { setError(t("emailFlow.sendError")); return; }
      setSendCount((count) => count + 1);
    } catch { if (isActive(ticket, generation)) setError(t("emailFlow.sendError")); }
    finally { ticket.finish(); }
  }
  return {
    requestForm,
    codeForm,
    email,
    error,
    sendCount,
    resend,
    changeEmail: () => { attempt.current += 1; setEmail(null); setError(null); setSendCount(0); codeForm.reset(); },
  };
}
`;
}
