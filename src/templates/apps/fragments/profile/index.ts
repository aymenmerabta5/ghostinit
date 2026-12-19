import { file, type TemplateFile } from "../../../shared.js";

type ProfileMode = "monorepo" | "single";
type ProfileRouter = "next" | "tanstack";

function profileModelContent(): string {
  return `export interface ProfileUser {
  readonly id: string;
  readonly name: string | null;
  readonly email: string;
  readonly role: string | null;
}

export function profileInitials(name: string | null, email: string): string {
  const parts = name?.trim().split(/\\s+/).filter(Boolean) ?? [];
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length >= 2 && first && last) return (first.charAt(0) + last.charAt(0)).toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  return email.slice(0, 2).toUpperCase() || "GI";
}

export function isAdminRole(role: string | null): boolean {
  return role === "admin" || role === "superAdmin";
}
`;
}

function profilePageContent(): string {
  return `import type * as React from "react";
import { ProfileView } from "./components/profile-view";
import type { ProfileUser } from "./model";

export function ProfilePage({ user }: { user: ProfileUser }): React.JSX.Element {
  return <ProfileView user={user} />;
}
`;
}

function profileViewContent(router: ProfileRouter, hasAdminNavigation = false): string {
  const linkImport =
    router === "next"
      ? 'import Link from "next/link";'
      : 'import { Link } from "@tanstack/react-router";';
  const linkAttribute = router === "next" ? "href" : "to";
  const destinationLink = (path: string): string =>
    `<Link ${linkAttribute}="${path}" className="rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">`;
  const adminNavigation = hasAdminNavigation
    ? `      {isAdminRole(user.role) ? <>${destinationLink("/admin/users")}{nav("users")}</Link></> : null}\n`
    : "";
  return `"use client";
import type * as React from "react";
${linkImport}
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";
import { ${hasAdminNavigation ? "isAdminRole, " : ""}profileInitials, type ProfileUser } from "../model";

export function ProfileView({ user }: { user: ProfileUser }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const nav = useSurfaceTranslations("header");
  return <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-8 sm:gap-10 sm:px-8 lg:px-10 lg:py-10">
    <header className="flex flex-col gap-2">
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("profileTitle")}</h1>
      <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("profileDescription")}</p>
    </header>
    <section className="ui-frame rounded-lg border border-border bg-card text-card-foreground shadow-surface">
      <div className="grid gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex items-center gap-4">
            <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-base font-semibold text-muted-foreground">{profileInitials(user.name, user.email)}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="truncate text-lg font-semibold leading-snug tracking-[-0.02em]">{user.name ?? t("profile.nameNotSet")}</h2>
              <p className="truncate text-sm text-muted-foreground"><bdi>{user.email}</bdi></p>
            </div>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1">
              <dt className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{t("profile.emailLabel")}</dt>
              <dd className="break-all text-sm leading-6"><bdi>{user.email}</bdi></dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">{t("profile.roleLabel")}</dt>
              <dd className="text-sm"><Badge variant="secondary">{user.role ?? "user"}</Badge></dd>
            </div>
          </dl>
        </div>
        <div className="flex min-w-0 flex-col items-start gap-4 lg:border-s lg:border-border/60 lg:ps-10">
          <p className="max-w-[45ch] text-sm leading-6 text-muted-foreground">{t("profile.readOnlyDescription")}</p>
          <Button className="w-auto" render={<Link ${linkAttribute}="/settings" />} nativeButton={false}>{t("profile.submit")}</Button>
        </div>
      </div>
    </section>
    <nav aria-label={nav("primaryNavigation")} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/60 pt-5">
      ${destinationLink("/dashboard")}{nav("dashboard")}</Link>
      ${destinationLink("/settings")}{nav("settings")}</Link>
${adminNavigation}    </nav>
  </main>;
}
`;
}

export function profileFeatureFiles(
  mode: ProfileMode = "monorepo",
  router: ProfileRouter = "next",
  hasAdminNavigation = false,
): TemplateFile[] {
  const root = mode === "monorepo" ? "apps/web/src" : "src";
  return [
    file(`${root}/features/profile/model.ts`, profileModelContent()),
    file(`${root}/features/profile/page.tsx`, profilePageContent()),
    file(
      `${root}/features/profile/components/profile-view.tsx`,
      profileViewContent(router, hasAdminNavigation),
    ),
  ];
}

export function nextProfilePageContent(isConvex = false, mode: ProfileMode = "monorepo"): string {
  const authImport = mode === "single" ? "@/server/auth" : "@repo/auth";
  return `import type * as React from "react";
import { cache, Suspense } from "react";
${isConvex ? "" : 'import { headers } from "next/headers";'}
import { redirect } from "next/navigation";
import { getRequestUser } from "${authImport}";
import { ProfilePage } from "@/features/profile/page";
import { ProfileRouteSkeleton } from "@/features/system/route-skeletons";

const getCachedSession = cache(async () => {
  const user = await getRequestUser(${isConvex ? "" : "await headers()"});
  return user ? { user } : null;
});

async function ProfileContent(): Promise<React.JSX.Element> {
  const session = await getCachedSession();
  if (!session?.user) redirect("/auth/sign-in");
  return <ProfilePage user={{ id: session.user.id, name: session.user.name ?? null, email: session.user.email, role: session.user.role ?? null }} />;
}

export default function ProfileRoutePage(): React.JSX.Element {
  return <Suspense fallback={<ProfileRouteSkeleton />}><ProfileContent /></Suspense>;
}
`;
}

export function tanstackProfilePageContent(
  isConvex = false,
  mode: ProfileMode = "monorepo",
): string {
  const authImport = mode === "single" ? "@/server/auth" : "@repo/auth";
  return `import * as React from "react";
import { cache } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
${isConvex ? "" : 'import { getRequestHeaders } from "@tanstack/react-start/server";'}
import { getRequestUser } from "${authImport}";
import { ProfilePage } from "@/features/profile/page";

const getCachedSession = cache(async () => {
  const user = await getRequestUser(${isConvex ? "" : "getRequestHeaders()"});
  return user ? { user } : null;
});
const getSessionFn = createServerFn({ method: "GET" }).handler(getCachedSession);

export const Route = createFileRoute("/profile")({
  beforeLoad: async () => {
    const session = await getSessionFn();
    if (!session?.user) throw redirect({ to: "/auth/sign-in" });
    return { session };
  },
  component: ProfileRoutePage,
});

function ProfileRoutePage(): React.JSX.Element {
  const { session } = Route.useRouteContext();
  return <ProfilePage user={{ id: session.user.id, name: session.user.name ?? null, email: session.user.email, role: session.user.role ?? null }} />;
}
`;
}
