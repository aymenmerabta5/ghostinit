import { file, type TemplateFile } from "../../../shared.js";
import { adminFeatureRoot, type AdminTemplateOptions } from "./model.js";

function createUserFormContent(): string {
  return `"use client";

import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import type { useCreateAdminUser } from "../use-create-admin-user";

export type CreateUserFormProps = ReturnType<typeof useCreateAdminUser>;

export function CreateUserForm({
  error,
  pending,
  form,
  translate,
}: CreateUserFormProps): React.JSX.Element {
  const roleOptions = [
    { label: translate("roles.user"), value: "user" },
    { label: translate("roles.admin"), value: "admin" },
  ] as const;

  return (
    <section className="ui-frame rounded-lg border border-border/80 bg-card shadow-surface">
      <header className="flex flex-col gap-2 border-b border-border/70 px-6 py-5 sm:px-8">
        <h2 className="text-base font-semibold tracking-[-0.015em]">{translate("create.cardTitle")}</h2>
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">{translate("create.cardDescription")}</p>
      </header>
      <div className="px-6 py-6 sm:px-8">
        {error ? (
          <Alert variant="destructive" role="alert" aria-live="polite" className="mb-6">
            <AlertTitle>{translate("create.errorTitle")}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <form.AppForm>
          <Form
            form={form}
            className="flex flex-col gap-8"
          >
            <FieldGroup className="gap-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <form.AppField name="name">
                  {(field) => (
                    <field.TextField
                      label={translate("create.nameLabel")}
                      description={translate("create.nameDescription")}
                      placeholder={translate("create.namePlaceholder")}
                      autoComplete="name"
                      disabled={pending}
                    />
                  )}
                </form.AppField>
                <form.AppField name="email">
                  {(field) => (
                    <field.TextField
                      type="email"
                      label={translate("create.emailLabel")}
                      description={translate("create.emailDescription")}
                      placeholder={translate("create.emailPlaceholder")}
                      autoComplete="email"
                      disabled={pending}
                    />
                  )}
                </form.AppField>
              </div>
              <div className="ui-rule" aria-hidden="true" />
              <div className="grid gap-6 sm:grid-cols-2">
                <form.AppField name="password">
                  {(field) => (
                    <field.PasswordField
                      label={translate("create.passwordLabel")}
                      description={translate("create.passwordDescription")}
                      autoComplete="new-password"
                      disabled={pending}
                    />
                  )}
                </form.AppField>
                <form.AppField name="role">
                  {(field) => (
                    <field.SelectField
                      label={translate("create.roleLabel")}
                      description={translate("create.roleDescription")}
                      options={roleOptions}
                      disabled={pending}
                    />
                  )}
                </form.AppField>
              </div>
            </FieldGroup>
            <div className="flex flex-col gap-4 border-t border-border/70 pt-6 sm:flex-row sm:items-center">
              <form.SubmitButton className="w-auto" pendingLabel={translate("create.creatingPending")}>
                {translate("create.submit")}
              </form.SubmitButton>
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <span className="text-[0.8125rem] leading-5 text-muted-foreground" role="status" aria-live="polite">
                    {isSubmitting ? translate("create.creating") : ""}
                  </span>
                )}
              </form.Subscribe>
            </div>
          </Form>
        </form.AppForm>
      </div>
    </section>
  );
}
`;
}

export function adminCreateUserFormFile(options: AdminTemplateOptions): TemplateFile {
  return file(
    `${adminFeatureRoot(options)}/components/create-user-form.tsx`,
    createUserFormContent(),
  );
}

export function nextAdminCreateUserPage(options: AdminTemplateOptions): TemplateFile {
  const root = options.sourceRoot === "src" ? "src/app" : "apps/web/src/app";
  return file(
    `${root}/admin/users/create/page.tsx`,
    `"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCreateUserFeature, useAdminUsersTranslations } from "@/features/admin-users";

export default function AdminCreateUserPage(): React.JSX.Element {
  const router = useRouter();
  const translate = useAdminUsersTranslations();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="ui-stagger flex flex-col gap-4">
        <Button className="w-auto self-start" variant="ghost" size="sm" render={<Link href="/admin/users" />} nativeButton={false}>
          <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
          {translate("create.back")}
        </Button>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{translate("create.shellTitle")}</h1>
          <p className="max-w-[60ch] text-base leading-7 text-muted-foreground">{translate("create.shellDescription")}</p>
        </div>
      </header>
      <div className="w-full max-w-2xl">
        <AdminCreateUserFeature onCreated={() => router.push("/admin/users")} />
      </div>
    </main>
  );
}
`,
  );
}
