import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceMembersCardContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
${i18n.importLine}
import type { WorkspaceMembers } from "../use-workspace-members";
import { MemberRow } from "./member-row";

export function MembersCard({ model }: { model: WorkspaceMembers }): React.JSX.Element {
${i18n.hookLine}
  const members = model.members;
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold leading-snug tracking-[-0.015em]">${i18n.child("members")}</h2>
          {members.length > 0 ? <Badge variant="outline" className="tabular-nums">{members.length}</Badge> : null}
        </div>
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("membersPolicyDescription")}</p>
      </header>
      <ul className="flex flex-col divide-y divide-border">
        {members.map((membership) => <MemberRow key={membership.id} membership={membership} model={model} />)}
      </ul>
    </section>
  );
}
`;
}

export function identityWorkspaceMemberRowContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
${i18n.importLine}
import { compactIdentityId } from "../access";
import type { WorkspaceMembers } from "../use-workspace-members";
import { organizationRole, type IdentityOrganizationMembership } from "../types";
import { MemberIdentity } from "./member-identity";

export function MemberRow({ membership, model }: { membership: IdentityOrganizationMembership; model: WorkspaceMembers }): React.JSX.Element {
${i18n.hookLine}
  const [confirmingRemoval, setConfirmingRemoval] = React.useState(false);
  const { access, pending, currentUser } = model;
  const roleLabel = (role: string) => t(role === "owner" ? "roles.owner" : role === "admin" ? "roles.admin" : "roles.member");
  const roleItems = access.rolesForMember(membership).map((value) => ({ value, label: roleLabel(value) }));
  const identityLabel = membership.name?.trim() || membership.email?.trim() || compactIdentityId(membership.userId);
  const manageable = access.canManageMember(membership);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <MemberIdentity userId={membership.userId} name={membership.name} email={membership.email} currentUser={currentUser} />
        {manageable ? null : <Badge variant="outline">{roleLabel(membership.role)}</Badge>}
      </div>
      {manageable ? (
        <div className="flex flex-wrap items-center gap-2">
          {confirmingRemoval ? (
            <div role="group" aria-label={t("remove")} className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1.5">
              <span className="max-w-40 truncate text-xs text-muted-foreground">{identityLabel}</span>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setConfirmingRemoval(false)}>{t("cancel")}</Button>
              <Button type="button" variant="destructive" disabled={pending} onClick={() => model.remove(membership)}>{t("remove")}</Button>
            </div>
          ) : (
            <>
              <Field className="w-auto">
                <FieldLabel className="sr-only" htmlFor={"member-role-" + membership.id}>{t("memberRole")}</FieldLabel>
                <Select items={roleItems} disabled={pending} value={membership.role} onValueChange={(value) => model.changeRole(membership, organizationRole(value))}>
                  <SelectTrigger id={"member-role-" + membership.id} className="h-10 min-w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {roleItems.map((role) => <SelectItem key={role.value} value={role.value}>{role.label}</SelectItem>)}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Button type="button" size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={pending} onClick={() => setConfirmingRemoval(true)}>{t("remove")}</Button>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
`;
}
