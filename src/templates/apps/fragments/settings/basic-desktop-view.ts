import type { DesktopMode } from "../../desktop/model.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../native-i18n.js";

export function desktopBasicSettingsViewContent(
  hasBilling = true,
  hasEmail = true,
  hasI18n = false,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(hasI18n, "settings", nativeI18nImportPath("desktop", mode));
  const supportingHooks = hasI18n
    ? '  const commonT = useTranslations("common");\n  const errorsT = useTranslations("errors");\n  const adminT = useTranslations("adminUsers");'
    : "";
  const billingLink = hasBilling
    ? `<Button render={<Link to="/billing" />} nativeButton={false} size="sm" variant="outline">${i18n.child("billing", "Billing")}</Button>`
    : "";
  const twoFactorLink = hasEmail
    ? `<Button render={<Link to="/2fa" />} nativeButton={false} variant="outline" className="justify-start">${i18n.child("security.twoFactor", "Two-factor")}</Button>`
    : "";
  const recoveryLink = hasEmail
    ? `<Button render={<Link to="/auth/forgot-password" />} nativeButton={false} variant="outline" className="justify-start">${i18n.child("native.forgotPassword", "Reset password")}</Button>`
    : "";
  const role = hasI18n
    ? '((user as { role?: string })?.role === "admin" || (user as { role?: string })?.role === "superAdmin") ? adminT("roles.admin") : adminT("roles.user")'
    : 'String((user as { role?: string })?.role ?? "user")';
  const securityPanel =
    hasEmail || hasBilling
      ? `<Card>
          <CardHeader>
            <CardTitle as="h2">${i18n.child("securityTitle", "Security")}</CardTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">${i18n.child("description", "Manage account and workspace preferences. Desktop uses the same Better Auth session as web.")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            ${twoFactorLink}
            ${recoveryLink}
          </CardContent>
        </Card>`
      : "";
  return `import { Link } from "@tanstack/react-router";
import type { SettingsUser } from "../model";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
${i18n.importLine}

export function BasicSettingsView({ user, isPending, isAuthenticated }: { user?: SettingsUser | null; isPending: boolean; isAuthenticated: boolean }) {
${i18n.hookLine}
${supportingHooks}
  if (isPending) return <main className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-8" aria-label={${hasI18n ? 'commonT("loading")' : '"Loading…"'}}><Skeleton className="h-8 w-48" /><Skeleton className="h-48 w-full" /></main>;
  if (!isAuthenticated || !user) {
    return (
      <main className="mx-auto flex w-full max-w-5xl px-6 py-8">
        <Empty className="w-full"><EmptyHeader><EmptyTitle>${i18n.child("native.signInRequired", "Sign in required")}</EmptyTitle></EmptyHeader><EmptyContent><Button render={<Link to="/" />} nativeButton={false} variant="outline">${hasI18n ? '{errorsT("backHome")}' : "Back to home"}</Button></EmptyContent></Empty>
      </main>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-1 border-b pb-5">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">${i18n.child("title", "Settings")}</h1>
        <p className="max-w-[60ch] text-sm text-muted-foreground">${i18n.child("description", "Manage account and workspace preferences. Desktop uses the same Better Auth session as web.")}</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card>
          <CardHeader className="flex-row items-center gap-4">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{String(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}</span>
            <div className="min-w-0">
              <CardTitle as="h2" className="truncate">{user.name ?? user.email}</CardTitle>
              <p className="truncate text-sm text-muted-foreground">{String(user.email ?? "")}</p>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs font-medium text-muted-foreground">${i18n.child("profile.emailLabel", "Email")}</dt>
                <dd className="truncate text-sm">{String(user.email ?? "")}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs font-medium text-muted-foreground">${i18n.child("profile.roleLabel", "Role")}</dt>
                <dd><Badge variant="secondary">{${role}}</Badge></dd>
              </div>
            </dl>
            <Field>
              <FieldLabel htmlFor="profile-name">${i18n.child("profile.nameLabel", "Name")}</FieldLabel>
              <Input id="profile-name" defaultValue={String((user as { name?: string | null })?.name ?? "")} readOnly placeholder={${i18n.value("profile.nameNotSet", "Not set")}} aria-describedby="profile-name-description" />
              <FieldDescription id="profile-name-description">${i18n.child("profile.readOnlyDescription", "Profile editing is available through the authenticated web surface.")}</FieldDescription>
            </Field>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button render={<Link to="/dashboard" />} nativeButton={false} size="sm" variant="outline">${i18n.child("dashboard", "Dashboard")}</Button>
              ${billingLink}
            </div>
          </CardContent>
        </Card>
        ${securityPanel}
      </div>
    </main>
  );
}
`;
}
