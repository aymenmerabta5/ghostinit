import { file, type TemplateFile } from "../../../shared.js";
import { fullDesktopCapabilities, type DesktopCapabilities, type DesktopMode } from "../model.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";

function dashboardIdentityContent(capabilities: DesktopCapabilities, mode: DesktopMode): string {
  const i18n = nativeI18nTemplate(
    capabilities.hasI18n,
    "dashboard",
    nativeI18nImportPath("desktop", mode),
  );
  const profileActions = [
    `<Button render={<Link to="/settings" />} nativeButton={false} size="sm" variant="outline">${i18n.child("identity.editProfile", "Edit profile")}</Button>`,
    capabilities.hasBilling
      ? `<Button render={<Link to="/billing" />} nativeButton={false} size="sm" variant="outline">${i18n.child("identity.billing", "Billing")}</Button>`
      : "",
    capabilities.hasAdmin
      ? `<Button render={<Link to="/admin" />} nativeButton={false} size="sm" variant="outline">${i18n.child("identity.admin", "Admin")}</Button>`
      : "",
  ].join("");
  return `import type * as React from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
${i18n.importLine}
export function DashboardIdentity({ user }: { user: { name?: string | null; email?: string | null } }): React.JSX.Element {
${i18n.hookLine}
  return (
    <section aria-label={${i18n.value("sessionTitle", "Current session")}} className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
      <Card>
        <CardHeader className="flex-row items-center gap-4">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}</span>
          <div className="min-w-0">
            <CardTitle as="h2" className="truncate">{user.name ?? user.email}</CardTitle>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">${profileActions}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle as="h2">${i18n.child("actions.security", "Security")}</CardTitle><p className="text-sm leading-relaxed text-muted-foreground">${i18n.child("desktop.securityDescription", "Password and two-factor settings stay with Better Auth.")}</p></CardHeader>
        <CardContent><Button render={<Link to="/settings" />} nativeButton={false} variant="outline">${i18n.child("desktop.openSettings", "Open settings")}</Button></CardContent>
      </Card>
    </section>
  );
}
`;
}

function desktopDashboardScreenContent(
  capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(
    capabilities.hasI18n,
    "dashboard",
    nativeI18nImportPath("desktop", mode),
  );
  const supportingHooks =
    capabilities.hasI18n && (capabilities.hasApi || capabilities.hasBilling)
      ? [
          '  const commonT = useTranslations("common");',
          capabilities.hasBilling ? '  const billingT = useTranslations("billing");' : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
  const preClass =
    "max-h-64 overflow-auto rounded-md border border-border bg-code p-3 font-mono text-xs leading-5 text-code-foreground whitespace-pre-wrap break-words";
  const apiSection = capabilities.hasApi
    ? `<Card className="min-w-0">
          <CardHeader><CardTitle as="h2">${i18n.child("desktop.applicationIdentity", "Application identity")}</CardTitle><p className="text-sm leading-relaxed text-muted-foreground">${i18n.child("desktop.applicationIdentityDescription", "Typed query from the application API.")}</p></CardHeader>
          <CardContent>
            ${
              capabilities.hasI18n
                ? `{me.isPending ? <div aria-busy="true" className="flex flex-col gap-2"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-3 w-1/2" /></div> : me.error ? <Alert variant="destructive"><AlertDescription>{commonT("error")}</AlertDescription></Alert> : <pre className="${preClass}">{JSON.stringify(me.data, null, 2)}</pre>}`
                : `{me.isPending ? <div aria-busy="true" className="flex flex-col gap-2"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-3 w-1/2" /></div> : me.error ? <Alert variant="destructive"><AlertDescription>{me.error instanceof Error ? me.error.message : "The request failed."}</AlertDescription></Alert> : <pre className="${preClass}">{JSON.stringify(me.data, null, 2)}</pre>}`
            }
          </CardContent>
        </Card>`
    : "";
  const billingSection = capabilities.hasBilling
    ? `<Card className="min-w-0">
          <CardHeader className="flex-row items-start justify-between gap-3"><div className="flex min-w-0 flex-col gap-1"><CardTitle as="h2">${capabilities.hasI18n ? '{billingT("subscriptions")}' : "Subscriptions"}</CardTitle><p className="text-sm leading-relaxed text-muted-foreground">${i18n.child("desktop.subscriptionDescription", "Cached and invalidated through typed oRPC keys.")}</p></div><Button render={<Link to="/billing" />} nativeButton={false} size="sm" variant="outline">${i18n.child("actions.manageBilling", "Manage")}</Button></CardHeader>
          <CardContent>
            ${
              capabilities.hasI18n
                ? `{subscriptions.isPending ? <div aria-busy="true" className="flex flex-col gap-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/3" /></div> : subscriptions.error ? <Alert variant="destructive"><AlertDescription>{commonT("error")}</AlertDescription></Alert> : (subscriptions.data?.subscriptions?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">{billingT("noSubscriptionsTitle")}</p> : <pre className="${preClass}">{JSON.stringify(subscriptions.data?.subscriptions ?? [], null, 2)}</pre>}`
                : `{subscriptions.isPending ? <div aria-busy="true" className="flex flex-col gap-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/3" /></div> : subscriptions.error ? <Alert variant="destructive"><AlertDescription>{subscriptions.error instanceof Error ? subscriptions.error.message : "Subscriptions are unavailable."}</AlertDescription></Alert> : (subscriptions.data?.subscriptions?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">No subscriptions yet.</p> : <pre className="${preClass}">{JSON.stringify(subscriptions.data?.subscriptions ?? [], null, 2)}</pre>}`
            }
          </CardContent>
        </Card>`
    : "";
  const dataSection =
    capabilities.hasApi || capabilities.hasBilling
      ? `      <div className="grid gap-4 md:grid-cols-2">
        ${apiSection}
        ${billingSection}
      </div>
`
      : "";
  const dataImports =
    capabilities.hasApi || capabilities.hasBilling
      ? 'import { Alert, AlertDescription } from "@/components/ui/alert";\nimport { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";'
      : "";

  return `import { Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
${dataImports}
import { useDesktopDashboard } from "./queries";
import { signOutDashboard } from "./mutations";
import { DashboardIdentity } from "./components/dashboard-identity";
${i18n.importLine}

export function DashboardScreen() {
${i18n.hookLine}
${supportingHooks}
  const { user, isPending, isAuthenticated${capabilities.hasApi ? ", me" : ""}${capabilities.hasBilling ? ", subscriptions" : ""} } = useDesktopDashboard();

  if (isPending) return <main className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-8" aria-label={${i18n.value("desktop.checkingSession", "Checking session…")}}><Skeleton className="h-8 w-48" /><Skeleton className="h-48 w-full" /></main>;
  if (!isAuthenticated || !user) {
    return (
      <main className="mx-auto flex w-full max-w-5xl px-6 py-8">
        <Empty className="w-full"><EmptyHeader><EmptyTitle>${i18n.child("desktop.signInRequired", "Sign in required")}</EmptyTitle><EmptyDescription>${i18n.child("desktop.signInDescription", "Open the sign-in route to continue.")}</EmptyDescription></EmptyHeader><EmptyContent><Button render={<Link to="/auth/sign-in" />} nativeButton={false}>${i18n.child("signIn", "Sign in")}</Button></EmptyContent></Empty>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1"><h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">${i18n.child("title", "Dashboard")}</h1><p className="max-w-[60ch] text-sm text-muted-foreground">${i18n.child("authenticatedDescription", "Account context and enabled application capabilities.")}</p></div>
        <Button type="button" variant="outline" size="sm" onClick={() => void signOutDashboard()}><LogOut aria-hidden />${i18n.child("desktop.signOut", "Sign out")}</Button>
      </header>

      <DashboardIdentity user={user} />

${dataSection}    </main>
  );
}
`;
}

export function desktopRouteDashboardContent(
  _capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  return `import { createFileRoute } from "@tanstack/react-router";
import { DashboardScreen } from "${mode === "single" ? "@/renderer" : "@"}/features/dashboard/screen";
export const Route = createFileRoute("/dashboard")({ component: DashboardScreen });
`;
}

export function desktopDashboardFeatureFiles(
  capabilities: DesktopCapabilities,
  mode: DesktopMode,
): TemplateFile[] {
  const root = `${mode === "single" ? "src" : "apps/desktop/src"}/renderer/features/dashboard`;
  return [
    file(`${root}/screen.tsx`, desktopDashboardScreenContent(capabilities, mode)),
    file(`${root}/components/dashboard-identity.tsx`, dashboardIdentityContent(capabilities, mode)),
    file(
      `${root}/mutations.ts`,
      `import { authClient } from "../../lib/auth";
export async function signOutDashboard(): Promise<void> { await authClient.signOut(); }
`,
    ),
    file(
      `${root}/queries.ts`,
      `import { useAuth } from "../../hooks/useAuth";
${capabilities.hasApi ? 'import { useQuery } from "@tanstack/react-query";\nimport { desktopQueryOptions' + (capabilities.hasBilling ? ", orpc" : "") + ' } from "../../lib/orpc";' : ""}
export function useDesktopDashboard() {
  const identity = useAuth();
${capabilities.hasApi ? "  const me = useQuery({ ...desktopQueryOptions.me(), enabled: identity.isAuthenticated });" : ""}
${capabilities.hasBilling ? "  const subscriptions = useQuery(orpc.billing.subscriptions.queryOptions({ enabled: identity.isAuthenticated }));" : ""}
  return { ...identity${capabilities.hasApi ? ", me" : ""}${capabilities.hasBilling ? ", subscriptions" : ""} };
}
`,
    ),
  ];
}
