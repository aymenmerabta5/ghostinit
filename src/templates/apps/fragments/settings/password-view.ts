export function passwordViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { PasswordForm } from "../use-password-form";
export function PasswordView({ model }: { model: PasswordForm }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const { form, error } = model;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("password.title")}</h2>
        </div>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("password.description")}</p>
      </header>
      {error ? <Alert variant="destructive"><AlertTitle>{t("password.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      <form.AppForm>
        <Form form={form} className="flex flex-col gap-5">
          <FieldGroup className="gap-5">
            <form.AppField name="currentPassword">
              {(field) => <field.PasswordField label={t("password.currentPasswordLabel")} autoComplete="current-password" required />}
            </form.AppField>
            <form.AppField name="newPassword">
              {(field) => <field.PasswordField label={t("password.newPasswordLabel")} description={t("password.newPasswordDescription")} autoComplete="new-password" required minLength={8} maxLength={64} />}
            </form.AppField>
          </FieldGroup>
          <form.SubmitButton className="w-auto self-start" pendingLabel={t("password.submitting")}>{t("password.submit")}</form.SubmitButton>
        </Form>
      </form.AppForm>
    </section>
  );
}
`;
}
