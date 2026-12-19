import type { HeaderNavigationCapabilities, RouterType } from "./shared.js";

function navigationEntries(
  router: RouterType,
  hasBilling: boolean,
  hasAdminNavigation: boolean,
  _hasPdf: boolean,
  hasMessaging: boolean,
  navigation: HeaderNavigationCapabilities,
) {
  return [
    { path: "/dashboard", label: "dashboard", icon: "LayoutDashboard", enabled: true },
    { path: "/profile", label: "profile", icon: "UserRound", enabled: true },
    { path: "/agent", label: "agent", icon: "Bot", enabled: navigation.agent },
    { path: "/messages", label: "messages", icon: "MessageSquare", enabled: hasMessaging },
    {
      path: "/notifications",
      label: "notifications",
      icon: "Bell",
      enabled: navigation.notifications,
    },
    {
      path: "/feature-flags",
      label: "featureFlags",
      icon: "Flag",
      enabled: navigation.featureFlags,
    },
    { path: "/jobs", label: "jobs", icon: "Workflow", enabled: navigation.jobs },
    { path: "/billing", label: "billing", icon: "CreditCard", enabled: hasBilling },
    { path: "/settings", label: "settings", icon: "Settings2", enabled: true },
    {
      path: router === "next" ? "/admin/users" : "/admin",
      label: "admin",
      icon: "ShieldCheck",
      enabled: hasAdminNavigation,
    },
  ].filter((entry) => entry.enabled);
}

export function workspaceNavigationModelContent(
  router: RouterType,
  hasBilling: boolean,
  hasAdminNavigation: boolean,
  hasPdf: boolean,
  hasMessaging: boolean,
  navigation: HeaderNavigationCapabilities,
): string {
  const entries = navigationEntries(
    router,
    hasBilling,
    hasAdminNavigation,
    hasPdf,
    hasMessaging,
    navigation,
  );
  const destinations = [
    ...new Set([
      ...entries.map(({ path }) => path),
      ...(hasAdminNavigation ? ["/admin/users"] : []),
    ]),
  ];
  const items = entries
    .map(
      ({ path, label }) =>
        `  { path: "${path}", label: "${label}", match: "${path === "/billing" ? "exact" : "subtree"}" },`,
    )
    .join("\n");
  return `export type WorkspaceDestination = ${destinations.map((path) => JSON.stringify(path)).join(" | ")};

export const WORKSPACE_NAVIGATION = [
${items}
] as const;

export function isCurrentPath(pathname: string, destination: string, match: "exact" | "subtree"): boolean {
  const normalized = pathname.replace(/\\/+$/, "") || "/";
  const root = destination.startsWith("/admin") ? "/admin" : destination;
  return normalized === root || (match === "subtree" && normalized.startsWith(root + "/"));
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "superAdmin";
}

// Register custom protected routes above; unknown routes retain the public layout.
export function workspaceSection(pathname: string): (typeof WORKSPACE_NAVIGATION)[number]["label"] | undefined {
  return WORKSPACE_NAVIGATION.find((entry) => isCurrentPath(pathname, entry.path, entry.match))?.label;
}
`;
}

export function workspaceNavigationContent(
  router: RouterType,
  hasBilling: boolean,
  hasAdminNavigation: boolean,
  hasPdf: boolean,
  hasMessaging: boolean,
  navigation: HeaderNavigationCapabilities,
): string {
  const entries = navigationEntries(
    router,
    hasBilling,
    hasAdminNavigation,
    hasPdf,
    hasMessaging,
    navigation,
  );
  const icons = entries.map((entry) => entry.icon).join(", ");
  const items = entries.map(({ label, icon }) => `  ${label}: ${icon},`).join("\n");
  return `"use client";

import type * as React from "react";
${router === "next" ? 'import Link from "next/link";' : 'import { Link } from "@tanstack/react-router";'}
import { ${icons} } from "lucide-react";
import { useSurfaceTranslations } from "@/lib/translations";
import type { WorkspaceIdentity } from "./workspace-identity";
import { WorkspaceIdentityStatus } from "./workspace-identity-status";

import { WORKSPACE_NAVIGATION, isCurrentPath } from "@/features/app-shell/navigation-model";

const ICONS = {
${items}
} as const;

export function WorkspaceNavigation({ pathname, identity, onNavigate }: {
  pathname: string; identity: WorkspaceIdentity; onNavigate?: () => void;
}): React.JSX.Element {
  const t = useSurfaceTranslations("header");
  if (identity.status !== "authenticated") return <WorkspaceIdentityStatus identity={identity} />;
  ${hasAdminNavigation ? 'const isAdmin = identity.user.role === "admin" || identity.user.role === "superAdmin";' : ""}
  return <nav aria-label={t("primaryNavigation")} className="flex flex-col gap-1">
    {WORKSPACE_NAVIGATION${hasAdminNavigation ? '.filter((item) => item.label !== "admin" || isAdmin)' : ""}.map(({ path, label, match }) => {
      const Icon = ICONS[label];
      const active = isCurrentPath(pathname, path, match);
      return <Link key={path} ${router === "next" ? "href" : "to"}={path} onClick={onNavigate} aria-current={active ? "page" : undefined}
        className={"relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors before:absolute before:inset-y-2.5 before:start-0 before:w-[2px] before:rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " + (active ? "bg-sidebar-accent text-sidebar-accent-foreground before:bg-primary" : "text-muted-foreground before:bg-transparent hover:bg-sidebar-accent/60 hover:text-sidebar-foreground")}>
        <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span className="min-w-0 break-words">{t(label)}</span>
      </Link>;
    })}
  </nav>;
}
`;
}
