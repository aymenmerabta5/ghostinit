import { file, type TemplateFile } from "../../../shared.js";

export function settingsPageContent(
  hasIdentityTransport = true,
  hasEmail = true,
  hasPasskey = true,
  useRsc = false,
  mode: "monorepo" | "single" = "monorepo",
): string {
  const applicationModule =
    mode === "monorepo" ? "@repo/services/application" : "@/server/services/application";
  const sessionsImport = hasIdentityTransport
    ? `import { SessionsCard } from "@/features/settings/sessions-card";`
    : "";
  const sessionsCard = hasIdentityTransport ? "<SessionsCard />" : "";
  const sessionsCardWithData = hasIdentityTransport
    ? "<SessionsCard initialSessions={initialSessions} initialScope={initialScope} />"
    : "";
  const passwordImports = hasEmail
    ? `import { PasswordCard } from "@/features/settings/password-card";
import { TwoFactorCard } from "@/features/settings/two-factor-card";`
    : "";
  const passkeyImport = hasPasskey
    ? `import { PasskeyCard } from "@/features/settings/passkey-card";`
    : "";
  const securitySection = hasEmail
    ? `<SettingsSection><div className="grid gap-10 xl:grid-cols-2 xl:gap-0"><div className="min-w-0 xl:pe-10"><PasswordCard /></div><div className="min-w-0 border-t border-border/60 pt-10 xl:border-s xl:border-t-0 xl:ps-10 xl:pt-0"><TwoFactorCard /></div></div></SettingsSection>`
    : "";
  const passkeySection = hasPasskey ? "<SettingsSection><PasskeyCard /></SettingsSection>" : "";
  const stack = (profile: string, sessions: string): string =>
    `<div className="flex min-w-0 flex-col">
      ${profile}
      ${securitySection}
      ${passkeySection}
      ${sessions ? `<SettingsSection>${sessions}</SettingsSection>` : ""}
      <SettingsSection><DangerZoneCard /></SettingsSection>
    </div>`;
  if (useRsc && hasIdentityTransport) {
    return `import type * as React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createRequestApplicationForRequest } from "${applicationModule}";
import { RequestOwnedSnapshot } from "@/components/request-owned-snapshot";
import { QueryAuthStatus } from "@/components/query-auth-boundary";
import { ProfileCard } from "@/features/settings/profile-card";
${passwordImports}
${passkeyImport}
import { DangerZoneCard } from "@/features/account-deletion/account-deletion";
${sessionsImport}

function SettingsSection({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-10 min-w-0 border-t border-border/60 pt-10 sm:mt-12 sm:pt-12">{children}</div>;
}

async function SettingsData(): Promise<React.JSX.Element> {
  const application = await createRequestApplicationForRequest(new Headers(await headers()));
  const me = await application.me();
  const principal = application.principal;
  if (!me.user || !principal) redirect("/auth/sign-in");
  const initialScope = {
    userId: principal.identityUserId,
    sessionId: principal.sessionId,
    tenantId: principal.activeOrganizationId,
    teamId: principal.activeTeamId,
  };
  const initialSessions = await application.identity.sessions.list();
  return <RequestOwnedSnapshot scope={initialScope}>${stack("<ProfileCard initialUser={me.user} />", sessionsCardWithData)}</RequestOwnedSnapshot>;
}

export default function SettingsPage(): React.JSX.Element {
  return <Suspense fallback={<QueryAuthStatus />}><SettingsData /></Suspense>;
}
`;
  }
  return `"use client";
import * as React from "react";
import { ProfileCard } from "@/features/settings/profile-card";
${passwordImports}
${passkeyImport}
import { DangerZoneCard } from "@/features/account-deletion/account-deletion";
${sessionsImport}
function SettingsSection({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-10 min-w-0 border-t border-border/60 pt-10 sm:mt-12 sm:pt-12">{children}</div>;
}
export default function SettingsPage(): React.JSX.Element {
  return ${stack("<ProfileCard />", sessionsCard)};
}
`;
}

export function settingsPage(
  hasIdentityTransport = true,
  hasEmail = true,
  hasPasskey = true,
  useRsc = false,
  mode: "monorepo" | "single" = "monorepo",
): TemplateFile {
  return file(
    "apps/web/src/app/settings/page.tsx",
    settingsPageContent(hasIdentityTransport, hasEmail, hasPasskey, useRsc, mode),
  );
}
