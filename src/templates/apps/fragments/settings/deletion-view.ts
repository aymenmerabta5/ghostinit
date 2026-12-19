export function oauthDeletionViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import type { AccountDeletion } from "../use-account-deletion";
export function DangerZoneView({ model }: { model: AccountDeletion }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const { error, pending } = model;
  return <Card className="border-destructive/25 bg-destructive/5 shadow-none">
    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <CardHeader className="p-0">
        <CardTitle as="h2" className="text-base tracking-[-0.015em] text-destructive">{t("danger.title")}</CardTitle>
        <CardDescription className="max-w-[60ch]">{t("danger.oauthDescription")}</CardDescription>
      </CardHeader>
      <CardFooter className="shrink-0 p-0">
        <Button className="w-auto" variant="destructive" disabled={pending} onClick={model.remove}>{pending ? t("danger.deleting") : t("danger.delete")}</Button>
      </CardFooter>
    </div>
    {error ? <div className="px-4 pb-4 sm:px-5 sm:pb-5"><Alert variant="destructive"><AlertTitle>{t("danger.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert></div> : null}
  </Card>;
}
`;
}
export function passwordDeletionViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { AccountDeletion } from "../use-account-deletion";
export function DangerZoneView({ model }: { model: AccountDeletion }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const { error, pending, open, form } = model;
  return (
    <Card className="border-destructive/25 bg-destructive/5 shadow-none">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <CardHeader className="p-0">
          <CardTitle as="h2" className="text-base tracking-[-0.015em] text-destructive">{t("danger.title")}</CardTitle>
          <CardDescription className="max-w-[60ch]">{t("danger.description")}</CardDescription>
        </CardHeader>
        <CardFooter className="shrink-0 p-0">
          <Dialog open={open} onOpenChange={model.onOpenChange}>
            <DialogTrigger render={<Button variant="destructive" />}>{t("danger.delete")}</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("danger.dialogTitle")}</DialogTitle>
                <DialogDescription className="max-w-[60ch]">{t("danger.dialogDescription")}</DialogDescription>
              </DialogHeader>
              {error ? <Alert variant="destructive"><AlertTitle>{t("danger.errorTitle")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
              <form.AppForm>
                <Form form={form} className="flex flex-col gap-4">
                  <FieldGroup>
                    <form.AppField name="password">
                      {(field) => <field.PasswordField label={t("danger.passwordLabel")} description={t("danger.passwordDescription")} placeholder={t("danger.passwordPlaceholder")} autoComplete="current-password" required />}
                    </form.AppField>
                  </FieldGroup>
                  <DialogFooter>
                    <Button type="button" variant="outline" disabled={pending} onClick={model.cancel}>{t("danger.cancel")}</Button>
                    <form.SubmitButton className="w-auto" variant="destructive" disabled={pending} pendingLabel={t("danger.deleting")}>{t("danger.confirm")}</form.SubmitButton>
                  </DialogFooter>
                </Form>
              </form.AppForm>
            </DialogContent>
          </Dialog>
        </CardFooter>
      </div>
    </Card>
  );
}
`;
}
