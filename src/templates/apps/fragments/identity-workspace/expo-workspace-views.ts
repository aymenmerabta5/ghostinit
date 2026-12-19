import { nativeI18nTemplate } from "../native-i18n.js";

function imports(name: string, hasI18n: boolean): string {
  const i18n = nativeI18nTemplate(hasI18n, "workspace");
  return `import type * as React from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { memberIdentityLabel } from "../access";
import type { Workspace${name} } from "../use-workspace-${name.toLowerCase()}";
${i18n.importLine}
function firstError(errors: readonly unknown[]): string | null {
  for (const error of errors) {
    if (typeof error === "string" && error) return error;
    if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  }
  return null;
}
`;
}

export function expoOrganizationsCardContent(hasI18n: boolean): string {
  const t = nativeI18nTemplate(hasI18n, "workspace");
  return `${imports("Organizations", hasI18n).replace('import { memberIdentityLabel } from "../access";\n', "").replace("ActivityIndicator, ScrollView, View", "ActivityIndicator, View")}
export function OrganizationsCard({ model }: { model: WorkspaceOrganizations }): React.JSX.Element {
${t.hookLine}
  const { form, organizations, organizationId, pending } = model;
  return <Card><CardHeader className="gap-1"><CardTitle>${t.child("organizations", "Organizations")}</CardTitle><CardDescription>${t.child("organizationsDescription", "Choose an organization or create a new workspace.")}</CardDescription></CardHeader><CardContent className="gap-4">
    {model.loading ? <View className="flex-row items-center gap-2"><ActivityIndicator /><Text className="text-sm text-muted-foreground">${t.child("loadingOrganizations", "Loading organizations")}</Text></View> : model.ready && organizations.length === 0 ? <View className="gap-1"><Text className="text-sm font-medium">${t.child("noOrganizations", "No organizations yet")}</Text><Text className="text-sm text-muted-foreground">${t.child("noOrganizationsDescription", "Create an organization to bring your team together.")}</Text></View> : <View className="overflow-hidden rounded-lg border border-border">{organizations.map((organization) => <Button key={organization.id} variant="ghost" accessibilityState={{ selected: organization.id === organizationId }} onPress={() => model.select(organization.id)} className={organization.id === organizationId ? "min-h-11 justify-start rounded-none border-b border-border bg-primary/5 px-3 py-2" : "min-h-11 justify-start rounded-none border-b border-border px-3 py-2"}><View className="flex-1 gap-0.5"><View className="flex-row items-center justify-between gap-2"><Text numberOfLines={1} className={organization.id === organizationId ? "flex-1 text-sm font-semibold text-primary" : "flex-1 text-sm font-medium"}>{organization.name}</Text>{organization.id === organizationId ? <View className="size-2 rounded-full bg-primary" /> : null}</View><Text numberOfLines={1} className="text-xs text-muted-foreground">{organization.slug}</Text></View></Button>)}</View>}
    <View className="gap-3 border-t border-border pt-4">
      <form.Field name="name">{(field) => <View className="gap-1"><Text className="text-sm font-medium">${t.child("organizationName", "Organization name")}</Text><Input accessibilityLabel={${t.value("organizationName", "Organization name")}} value={field.state.value} onChangeText={field.handleChange} onBlur={field.handleBlur} maxLength={120} />{firstError(field.state.meta.errors) ? <Text accessibilityRole="alert" className="text-sm text-destructive">{firstError(field.state.meta.errors)}</Text> : null}</View>}</form.Field>
      <form.Field name="slug">{(field) => <View className="gap-1"><Text className="text-sm font-medium">${t.child("organizationSlug", "Organization slug")}</Text><Input accessibilityLabel={${t.value("organizationSlug", "Organization slug")}} value={field.state.value} onChangeText={field.handleChange} onBlur={field.handleBlur} autoCapitalize="none" maxLength={80} />{firstError(field.state.meta.errors) ? <Text accessibilityRole="alert" className="text-sm text-destructive">{firstError(field.state.meta.errors)}</Text> : null}</View>}</form.Field>
      <View className="flex-row flex-wrap gap-2"><Button isLoading={pending} disabled={pending} onPress={() => void form.handleSubmit()}><Text>${t.child("createOrganization", "Create organization")}</Text></Button>{organizationId ? <Button variant="outline" disabled={pending} onPress={model.activate}><Text>${t.child("useOrganization", "Use organization")}</Text></Button> : null}</View>
    </View>
  </CardContent></Card>;
}
`;
}

export function expoMembersCardContent(hasI18n: boolean): string {
  const t = nativeI18nTemplate(hasI18n, "workspace");
  return `${imports("Members", hasI18n)
    .replace("ActivityIndicator, ScrollView, View", "ActivityIndicator, View")
    .replace('import { Input } from "@/components/ui/input";\n', "")
    .replace(/function firstError[^]*?\n}\n/, "")}
export function MembersCard({ model, loading }: { model: WorkspaceMembers; loading: boolean }): React.JSX.Element {
${t.hookLine}
  const roleLabel = (role: string) => role === "owner" ? ${t.value("roles.owner", "Owner")} : role === "admin" ? ${t.value("roles.admin", "Admin")} : ${t.value("roles.member", "Member")};
  return <Card><CardHeader className="gap-1"><CardTitle>${t.child("members", "Members")}</CardTitle><CardDescription>${t.child("membersPolicyDescription", "Each member's role determines what they can view and manage.")}</CardDescription></CardHeader><CardContent className="gap-3">
    {loading ? <ActivityIndicator accessibilityLabel={${t.value("members", "Members")}} /> : null}
    {model.members.map((member) => <View key={member.id} className="gap-3 border-b border-border py-3">
      <View className="gap-0.5"><Text className="text-sm font-medium">{memberIdentityLabel(member, model.currentUser, { you: ${t.value("you", "You")}, member: ${t.value("memberLabel", "Member")} })}</Text><Text className="text-xs text-muted-foreground">{roleLabel(member.role)}</Text></View>
      {model.access.canManageMember(member) ? <View className="flex-row flex-wrap items-center gap-2">
        {model.access.rolesForMember(member).map((role) => <Button key={role} size="sm" accessibilityState={{ selected: role === member.role }} variant={role === member.role ? "default" : "outline"} disabled={model.pending || role === member.role} onPress={() => model.changeRole(member, role)}><Text>{roleLabel(role)}</Text></Button>)}
        <Button size="sm" variant="destructive" disabled={model.pending} onPress={() => model.remove(member)}><Text>${t.child("remove", "Remove")}</Text></Button>
      </View> : null}
    </View>)}
  </CardContent></Card>;
}
`;
}

export function expoTeamsCardContent(hasI18n: boolean): string {
  const t = nativeI18nTemplate(hasI18n, "workspace");
  return `${imports("Teams", hasI18n).replace('import { memberIdentityLabel } from "../access";\n', 'import { TeamMembersCard } from "./team-members-card";\n')}
export function TeamsCard({ model, loading }: { model: WorkspaceTeams; loading: boolean }): React.JSX.Element {
${t.hookLine}
  const { form } = model;
  return <Card><CardHeader className="gap-1"><CardTitle>${t.child("teams", "Teams")}</CardTitle><CardDescription>${t.child("teamsDescription", "Create teams and assign existing organization members.")}</CardDescription></CardHeader><CardContent className="gap-4">
    {loading ? <ActivityIndicator accessibilityLabel={${t.value("teams", "Teams")}} /> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">{model.teams.map((team) => <Button key={team.id} size="sm" accessibilityState={{ selected: team.id === model.teamId }} variant={team.id === model.teamId ? "default" : "outline"} onPress={() => model.select(team.id)}><Text>{team.name}</Text></Button>)}</ScrollView>
    {model.access.canWriteTeams ? <View className="gap-3 border-t border-border pt-4"><form.Field name="name">{(field) => <View className="gap-1"><Text className="text-sm font-medium">${t.child("teamName", "Team name")}</Text><Input accessibilityLabel={${t.value("teamName", "Team name")}} value={field.state.value} onChangeText={field.handleChange} onBlur={field.handleBlur} maxLength={100} />{firstError(field.state.meta.errors) ? <Text accessibilityRole="alert" className="text-sm text-destructive">{firstError(field.state.meta.errors)}</Text> : null}</View>}</form.Field><Button isLoading={model.pending} disabled={model.pending} onPress={() => void form.handleSubmit()}><Text>${t.child("create", "Create")}</Text></Button></View> : null}
    {model.access.canActivateTeam ? <Button variant="outline" disabled={model.pending} onPress={model.activate}><Text>${t.child("setActiveTeam", "Set active team")}</Text></Button> : null}
    <TeamMembersCard model={model} />
  </CardContent></Card>;
}
`;
}

export function expoTeamMembersCardContent(hasI18n: boolean): string {
  const t = nativeI18nTemplate(hasI18n, "workspace");
  return `import type * as React from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { memberIdentityLabel, type MemberIdentityLike } from "../access";
import type { WorkspaceTeams } from "../use-workspace-teams";
${t.importLine}
export function TeamMembersCard({ model }: { model: WorkspaceTeams }): React.JSX.Element {
${t.hookLine}
  const { memberForm } = model;
  const memberLabel = (member: MemberIdentityLike) => memberIdentityLabel(member, model.currentUser, { you: ${t.value("you", "You")}, member: ${t.value("memberLabel", "Member")} });
  return <>
    {model.teamId && model.access.canWriteTeams && model.membersReady ? <View className="gap-3 border-t border-border pt-4"><memberForm.Field name="userId">{(field) => <View className="gap-2"><Text className="text-sm font-medium">${t.child("memberUserId", "Organization member")}</Text>{model.access.availableTeamMembers.length === 0 ? <Text className="text-sm text-muted-foreground">${t.child("noEligibleMembers", "Every organization member is already on this team.")}</Text> : model.access.availableTeamMembers.map((member) => <Button key={member.userId} variant={field.state.value === member.userId ? "default" : "outline"} accessibilityState={{ selected: field.state.value === member.userId }} disabled={model.pending} onPress={() => field.handleChange(member.userId)}><Text>{memberLabel(member)}</Text></Button>)}</View>}</memberForm.Field><Button isLoading={model.pending} disabled={model.pending} onPress={() => void memberForm.handleSubmit()}><Text>${t.child("add", "Add")}</Text></Button></View> : null}
    {model.teamMembers.length ? <View className="border-t border-border">{model.teamMembers.map((member) => <View key={member.userId} className="min-h-11 flex-row items-center justify-between gap-3 border-b border-border py-2"><Text className="flex-1 text-sm">{memberLabel(model.members.find((candidate) => candidate.userId === member.userId) ?? { userId: member.userId })}</Text>{model.access.canWriteTeams ? <Button size="sm" variant="outline" disabled={model.pending} onPress={() => model.removeMember(member.userId)}><Text>${t.child("remove", "Remove")}</Text></Button> : null}</View>)}</View> : null}
  </>;
}
`;
}

export function expoInvitationsCardContent(hasI18n: boolean): string {
  const t = nativeI18nTemplate(hasI18n, "workspace");
  return `${imports("Invitations", hasI18n).replace('import { memberIdentityLabel } from "../access";\n', "").replace("ActivityIndicator, ScrollView, View", "ActivityIndicator, View")}
export function InvitationsCard({ model, loading }: { model: WorkspaceInvitations; loading: boolean }): React.JSX.Element {
${t.hookLine}
  const { form } = model;
  const roles = model.permissions.isOwner ? (["owner", "admin", "member"] as const) : (["admin", "member"] as const);
  const roleLabel = (role: string) => role === "owner" ? ${t.value("roles.owner", "Owner")} : role === "admin" ? ${t.value("roles.admin", "Admin")} : ${t.value("roles.member", "Member")};
  const statusLabel = (status: string) => status === "accepted" ? ${t.value("statuses.accepted", "Accepted")} : status === "rejected" ? ${t.value("statuses.rejected", "Rejected")} : status === "expired" ? ${t.value("statuses.expired", "Expired")} : status === "cancelled" ? ${t.value("statuses.cancelled", "Cancelled")} : ${t.value("statuses.pending", "Pending")};
  return <Card><CardHeader className="gap-1"><CardTitle>${t.child("invitations", "Invitations")}</CardTitle><CardDescription>${t.child("invitationsDescription", "Invite members and process pending invitations.")}</CardDescription></CardHeader><CardContent className="gap-4">
    {loading ? <ActivityIndicator accessibilityLabel={${t.value("invitations", "Invitations")}} /> : null}
    {model.canWrite ? <View className="gap-3"><form.Field name="email">{(field) => <View className="gap-1"><Text className="text-sm font-medium">${t.child("inviteEmail", "Invite email")}</Text><Input accessibilityLabel={${t.value("inviteEmail", "Invite email")}} value={field.state.value} onChangeText={field.handleChange} onBlur={field.handleBlur} keyboardType="email-address" autoCapitalize="none" />{firstError(field.state.meta.errors) ? <Text accessibilityRole="alert" className="text-sm text-destructive">{firstError(field.state.meta.errors)}</Text> : null}</View>}</form.Field><form.Field name="role">{(field) => <View className="gap-2"><Text className="text-sm font-medium">${t.child("roleLabel", "Role")}</Text><View className="flex-row flex-wrap gap-2">{roles.map((role) => <Button key={role} size="sm" accessibilityState={{ selected: role === field.state.value }} variant={role === field.state.value ? "default" : "outline"} disabled={model.pending} onPress={() => field.handleChange(role)}><Text>{roleLabel(role)}</Text></Button>)}</View>{firstError(field.state.meta.errors) ? <Text accessibilityRole="alert" className="text-sm text-destructive">{firstError(field.state.meta.errors)}</Text> : null}</View>}</form.Field><Button isLoading={model.pending} disabled={model.pending} onPress={() => void form.handleSubmit()}><Text>${t.child("sendInvitation", "Send invitation")}</Text></Button></View> : null}
    {model.invitations.map((invitation) => <View key={invitation.id} className="gap-2 border-b border-border py-3"><View className="flex-row flex-wrap items-center justify-between gap-2"><Text numberOfLines={1} className="flex-1 text-sm font-medium">{invitation.email}</Text><Text className="text-xs text-muted-foreground">{roleLabel(invitation.role)}</Text></View><Text className="text-xs text-muted-foreground">{statusLabel(invitation.status)}</Text>{invitation.status === "pending" ? <View className="flex-row flex-wrap gap-2">{model.canAccept(invitation) ? <Button size="sm" variant="outline" disabled={model.pending} onPress={() => model.accept(invitation)}><Text>${t.child("accept", "Accept")}</Text></Button> : null}{model.canCancel ? <Button size="sm" variant="destructive" disabled={model.pending} onPress={() => model.cancel(invitation)}><Text>${t.child("cancel", "Cancel")}</Text></Button> : null}</View> : null}</View>)}
  </CardContent></Card>;
}
`;
}
