export function profileViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { ProfileForm } from "../use-profile-form";
export function ProfileView({ email, role, model }: { email: string; role: string; model: ProfileForm }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const { form, error } = model;
  const monogram = (email.trim().slice(0, 2) || "?").toUpperCase();
  return (
    <Card className="ui-frame">
      <div className="grid gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex items-center gap-4">
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-semibold text-muted-foreground">{monogram}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("profile.title")}</h2>
              <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("profileDescription")}</p>
            </div>
          </div>
          <dl className="flex flex-col gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <dt className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{t("profile.emailLabel")}</dt>
              <dd className="break-all text-sm leading-6"><bdi>{email}</bdi></dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{t("profile.roleLabel")}</dt>
              <dd className="text-sm"><span className="inline-flex items-center rounded-full border border-transparent bg-secondary px-2.5 py-0.5 text-xs font-medium leading-5 text-secondary-foreground">{role}</span></dd>
            </div>
          </dl>
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:border-s lg:border-border/60 lg:ps-10">
          {error ? <Alert variant="destructive"><AlertTitle>{t("profile.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
          <form.AppForm>
            <Form form={form} className="flex max-w-xl flex-col gap-5">
              <FieldGroup>
                <form.AppField name="name">
                  {(field) => <field.TextField label={t("profile.nameLabel")} description={t("profile.nameDescription")} placeholder={t("profile.namePlaceholder")} autoComplete="name" required maxLength={50} />}
                </form.AppField>
              </FieldGroup>
              <form.SubmitButton className="w-auto self-start" pendingLabel={t("profile.submitting")}>{t("profile.submit")}</form.SubmitButton>
            </Form>
          </form.AppForm>
        </div>
      </div>
    </Card>
  );
}
`;
}
