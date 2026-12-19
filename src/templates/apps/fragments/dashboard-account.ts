type DashboardRouter = "next" | "tanstack";

function linkImport(router: DashboardRouter): string {
  return router === "next"
    ? 'import Link from "next/link";'
    : 'import { Link } from "@tanstack/react-router";';
}

export function dashboardUserTypesContent(): string {
  return `export interface DashboardUser {
  name?: string | null;
  email?: string | null;
  role?: unknown;
}

export interface DashboardIdentityState {
  user: DashboardUser | null | undefined;
  pending: boolean;
  error: unknown;
}
`;
}

export function dashboardAccountContent(
  router: DashboardRouter,
  hasAdminNavigation: boolean,
  name = "IdentityCard",
): string {
  const link = router === "next" ? "href" : "to";
  return `"use client";
import type * as React from "react";
${linkImport(router)}
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";
import { DashboardIdentityStatus } from "./identity-state";
import type { DashboardIdentityState } from "../types";

function isAdminRole(role: unknown): boolean {
  return role === "admin" || role === "superAdmin";
}

export function ${name}({ user, pending, error }: DashboardIdentityState): React.JSX.Element {
  const t = useSurfaceTranslations("dashboard");
  if (!user) return <DashboardIdentityStatus pending={pending} error={error} className="lg:col-span-7" />;
  const name = String(user.name || t("identity.nameNotSet"));
  const role = user.role ?? "user";
  const roleLabel = role === "user" ? t("identity.roleUser")
    : isAdminRole(role) ? t("identity.roleAdmin") : String(role);
  const initials = String(user.name || user.email || "U").trim().split(/\\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  return <section aria-labelledby="dashboard-profile-title" className="relative min-w-0 overflow-hidden rounded-lg border bg-card shadow-surface lg:col-span-7">
    <div aria-hidden className="ui-spectral h-0.5 w-full" />
    <div className="flex flex-wrap items-start justify-between gap-4 p-6 sm:p-8">
      <div className="flex min-w-0 items-center gap-4">
        <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/5 text-lg font-semibold tracking-tight text-primary sm:size-16">{initials}</span>
        <div className="min-w-0">
          <h2 id="dashboard-profile-title" className="break-words text-xl font-semibold leading-tight tracking-[-0.035em] sm:text-2xl">{name}</h2>
          <p className="mt-1 break-all text-sm leading-6 text-muted-foreground">{String(user.email ?? "")}</p>
        </div>
      </div>
      <Badge variant="secondary" className="max-w-full shrink-0"><bdi className="min-w-0 break-words">{roleLabel}</bdi></Badge>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-t px-6 py-4 sm:px-8">
      <Button size="sm" render={<Link ${link}="/settings" />} nativeButton={false}>{t("identity.editProfile")}</Button>
      ${hasAdminNavigation ? `{isAdminRole(user.role) ? <Button variant="outline" size="sm" render={<Link ${link}="/admin" />} nativeButton={false}>{t("identity.admin")}</Button> : null}` : ""}
    </div>
  </section>;
}
`;
}

export function dashboardActionsContent(
  router: DashboardRouter,
  hasBilling: boolean,
  name = "ActionsCard",
): string {
  const link = router === "next" ? "href" : "to";
  const action = (target: string, label: string, icon: string): string =>
    `<Link ${link}="${target}" className="group flex min-h-16 items-center gap-3 rounded-md py-3 text-sm font-medium outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">${icon}</span>
        <span className="min-w-0 flex-1">${label}</span>
      </Link>`;
  return `"use client";
import type * as React from "react";
${linkImport(router)}
import { ShieldCheck${hasBilling ? ", CreditCard" : ""} } from "lucide-react";
import { useSurfaceTranslations } from "@/lib/translations";

export function ${name}(): React.JSX.Element {
  const t = useSurfaceTranslations("dashboard");
  return <section aria-labelledby="dashboard-actions-title" className="min-w-0 border-t pt-6 lg:col-span-5 lg:border-s lg:border-t-0 lg:ps-8 lg:pt-0">
    <h2 id="dashboard-actions-title" className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("actions.title")}</h2>
    <div className="mt-3 divide-y ui-stagger">
      ${action("/settings", '{t("actions.security")}', '<ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden />')}
      ${
        hasBilling
          ? action(
              "/billing",
              '{t("actions.manageBilling")}',
              '<CreditCard className="size-4" strokeWidth={1.75} aria-hidden />',
            )
          : ""
      }
    </div>
  </section>;
}
`;
}
