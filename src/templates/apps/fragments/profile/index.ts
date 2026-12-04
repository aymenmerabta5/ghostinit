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

function profileViewContent(router: ProfileRouter): string {
  const linkImport =
    router === "next"
      ? 'import Link from "next/link";'
      : 'import { Link } from "@tanstack/react-router";';
  const linkAttribute = router === "next" ? "href" : "to";
  const destinationLink = (path: string): string =>
    `<Button variant="outline" render={<Link ${linkAttribute}="${path}" />} nativeButton={false}>`;
  return `"use client";
import type * as React from "react";
${linkImport}
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import { isAdminRole, profileInitials, type ProfileUser } from "../model";

export function ProfileView({ user }: { user: ProfileUser }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const nav = useSurfaceTranslations("header");
  return <main className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-5 py-8 sm:px-8 lg:py-10">
    <div className="flex flex-col gap-2">
      <h1 className="text-3xl font-semibold tracking-tight">{t("profileTitle")}</h1>
      <p className="max-w-[65ch] text-sm leading-6 text-muted-foreground">{t("profileDescription")}</p>
    </div>
    <Card>
      <CardHeader>
        <div className="flex items-center gap-4">
          <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-muted font-semibold text-muted-foreground">{profileInitials(user.name, user.email)}</span>
          <div className="min-w-0">
            <CardTitle as="h2" className="truncate">{user.name ?? t("profile.nameNotSet")}</CardTitle>
            <CardDescription className="truncate">{user.email}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1"><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("profile.emailLabel")}</dt><dd className="break-all text-sm">{user.email}</dd></div>
          <div className="flex flex-col gap-1"><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("profile.roleLabel")}</dt><dd className="text-sm"><Badge variant="secondary">{user.role ?? "user"}</Badge></dd></div>
        </dl>
        <Button className="w-auto self-start" render={<Link ${linkAttribute}="/settings" />} nativeButton={false}>{t("profile.submit")}</Button>
      </CardContent>
    </Card>
    <nav aria-label={nav("primaryNavigation")} className="flex flex-wrap gap-2">
      ${destinationLink("/dashboard")}{nav("dashboard")}</Button>
      ${destinationLink("/settings")}{nav("settings")}</Button>
      {isAdminRole(user.role) ? <>${destinationLink("/admin/users")}{nav("users")}</Button></> : null}
    </nav>
  </main>;
}
`;
}

export function profileFeatureFiles(
  mode: ProfileMode = "monorepo",
  router: ProfileRouter = "next",
): TemplateFile[] {
  const root = mode === "monorepo" ? "apps/web/src" : "src";
  return [
    file(`${root}/features/profile/model.ts`, profileModelContent()),
    file(`${root}/features/profile/page.tsx`, profilePageContent()),
    file(`${root}/features/profile/components/profile-view.tsx`, profileViewContent(router)),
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
