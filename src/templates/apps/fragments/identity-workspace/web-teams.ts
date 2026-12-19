import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceTeamsCardContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
${i18n.importLine}
import type { WorkspaceTeams } from "../use-workspace-teams";
import { TeamMembers } from "./team-members";

export function TeamsCard({ model }: { model: WorkspaceTeams }): React.JSX.Element {
${i18n.hookLine}
  const { access, form, pending, teamId, teams } = model;
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1.5">
        <h2 className="text-base font-semibold leading-snug tracking-[-0.015em]">${i18n.child("teams")}</h2>
        <p className="max-w-[60ch] text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("teamsDescription")}</p>
      </header>
      {teams.length > 0 ? (
        <ToggleGroup className="flex-wrap justify-start" value={teamId ? [teamId] : []} onValueChange={(values: string[]) => { const selected = values[0]; if (selected) model.select(selected); }} spacing={1} aria-label={${i18n.value("selectTeam")}}>
          {teams.map((team) => <ToggleGroupItem key={team.id} value={team.id}>{team.name}</ToggleGroupItem>)}
        </ToggleGroup>
      ) : null}
      {teamId ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={pending || !access.canActivateTeam} onClick={model.activate}>${i18n.child("useSelectedTeam")}</Button>
          {model.currentUser && model.membersReady && !access.canActivateTeam ? <p className="text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("teamMembershipRequired")}</p> : null}
        </div>
      ) : null}
      {access.canWriteTeams ? (
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-3 border-t border-border pt-4">
            <form.AppField name="name">{(field) => <field.TextField label={t("teamName")} placeholder={t("teamNamePlaceholder")} required maxLength={100} />}</form.AppField>
            <form.SubmitButton className="self-start" disabled={pending}>${i18n.child("create")}</form.SubmitButton>
          </Form>
        </form.AppForm>
      ) : null}
      <TeamMembers model={model} />
    </section>
  );
}
`;
}

export function identityWorkspaceTeamMembersContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
${i18n.importLine}
import { memberIdentityLabel } from "../access";
import type { WorkspaceTeams } from "../use-workspace-teams";
import { MemberIdentity } from "./member-identity";

export function TeamMembers({ model }: { model: WorkspaceTeams }): React.JSX.Element {
${i18n.hookLine}
  const { access, memberForm, members, pending, currentUser, teamId, teamMembers } = model;
  const memberItems = access.availableTeamMembers.map((member) => ({ value: member.userId, label: memberIdentityLabel(member, currentUser, { you: t("you"), member: t("memberLabel") }) }));
  const memberFor = (userId: string) => members.find((member) => member.userId === userId);
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      {access.canWriteTeams && teamId ? (
        memberItems.length > 0 ? (
          <memberForm.AppForm>
            <Form form={memberForm} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <memberForm.AppField name="userId">{(field) => <field.SelectField label={t("selectMember")} options={memberItems} />}</memberForm.AppField>
              <memberForm.SubmitButton className="sm:w-auto" disabled={pending}>${i18n.child("addMember")}</memberForm.SubmitButton>
            </Form>
          </memberForm.AppForm>
        ) : model.membersReady ? (
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">${i18n.child("noEligibleMembers")}</p>
        ) : null
      ) : null}
      {teamMembers.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border">
          {teamMembers.map((membership) => (
            <li key={membership.userId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <MemberIdentity userId={membership.userId} name={memberFor(membership.userId)?.name} email={memberFor(membership.userId)?.email} currentUser={currentUser} />
              {access.canWriteTeams ? <Button size="sm" variant="outline" disabled={pending || !model.membersReady} onClick={() => model.removeMember(membership.userId)}>${i18n.child("remove")}</Button> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
`;
}
