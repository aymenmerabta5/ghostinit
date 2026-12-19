import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceInvitationsCardContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
${i18n.importLine}
import type { WorkspaceInvitations } from "../use-workspace-invitations";
import { InvitationRow } from "./invitation-row";

interface InvitationsCardProps {
  model: WorkspaceInvitations;
}

export function InvitationsCard({ model }: InvitationsCardProps): React.JSX.Element {
${i18n.hookLine}
  const { form, invitations, pending, permissions } = model;
  const roleItems = [{ label: t("roles.admin"), value: "admin" }, { label: t("roles.member"), value: "member" }] as const;
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold leading-snug tracking-[-0.015em]">${i18n.child("invitations")}</h2>
          {invitations.length > 0 ? <Badge variant="outline" className="tabular-nums">{invitations.length}</Badge> : null}
        </div>
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("invitationsDescription")}</p>
      </header>
      {model.canWrite ? (
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-3 rounded-md border border-border bg-muted/30 p-3 sm:p-4">
            <FieldGroup className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem] sm:items-end">
              <form.AppField name="email">{(field) => <field.TextField type="email" label={t("inviteEmail")} placeholder={t("inviteEmailPlaceholder")} required />}</form.AppField>
              <form.AppField name="role">{(field) => <field.SelectField label={t("roleLabel")} options={roleItems} />}</form.AppField>
            </FieldGroup>
            <form.SubmitButton className="self-start" disabled={pending}>${i18n.child("invite")}</form.SubmitButton>
          </Form>
        </form.AppForm>
      ) : null}
      {!permissions.isPending && !permissions.hasError && !permissions.canReadInvitations ? (
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("invitationsRestricted")}</p>
      ) : null}
      {permissions.canReadInvitations && invitations.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border border-t border-border">
          {invitations.map((invitation) => <InvitationRow key={invitation.id} invitation={invitation} pending={pending} canCancel={model.canCancel} canAccept={model.canAccept(invitation)} onAccept={() => model.accept(invitation)} onCancel={() => model.cancel(invitation)} />)}
        </ul>
      ) : null}
    </section>
  );
}
`;
}
