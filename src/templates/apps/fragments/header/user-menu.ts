/** Authenticated user dropdown, separated from the header navigation orchestrator. */
import type { HeaderNavigationCapabilities, RouterType } from "./shared.js";

export function headerUserMenuContent(
  _router: RouterType,
  hasBilling = true,
  hasAdminNavigation = true,
  hasMessaging = false,
  _hasPdf = false,
  navigation: HeaderNavigationCapabilities = {},
): string {
  const destination = (enabled: boolean | undefined, path: string, label: string): string =>
    enabled
      ? `          <DropdownMenuItem onClick={() => onNavigate("${path}")}>{t("${label}")}</DropdownMenuItem>\n`
      : "";
  const billingDestination = destination(hasBilling, "/billing", "billing");
  const messagingDestination = destination(hasMessaging, "/messages", "messages");
  const extraDestinations = [
    destination(navigation.agent, "/agent", "agent"),
    destination(navigation.notifications, "/notifications", "notifications"),
    destination(navigation.featureFlags, "/feature-flags", "featureFlags"),
    destination(navigation.jobs, "/jobs", "jobs"),
  ].join("");
  const adminNavigation = hasAdminNavigation
    ? `          {user?.role === "admin" || user?.role === "superAdmin" ? <DropdownMenuItem onClick={() => onNavigate("/admin/users")}>{t("users")}</DropdownMenuItem> : null}`
    : "";
  const dropdownNav = `          <DropdownMenuItem onClick={() => onNavigate("/dashboard")}>{t("dashboard")}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onNavigate("/profile")}>{t("profile")}</DropdownMenuItem>
${extraDestinations}
${messagingDestination}
${billingDestination}
          <DropdownMenuItem onClick={() => onNavigate("/settings")}>{t("settings")}</DropdownMenuItem>
${adminNavigation}`;

  return `"use client";

import * as React from "react";
import { type WorkspaceDestination } from "@/features/app-shell/navigation-model";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSurfaceTranslations } from "@/lib/translations";

export interface HeaderUser {
  name?: string | null;
  email?: string | null;
  role?: string | null;
}

function getInitials(user: HeaderUser | null): string {
  if (user?.name) {
    const parts = user.name.trim().split(/\\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }
  return user?.email?.slice(0, 2).toUpperCase() ?? "U";
}

export function HeaderUserMenu({ user, onNavigate, onSignOut }: {
  user: HeaderUser | null;
  onNavigate(destination: WorkspaceDestination): void;
  onSignOut(): Promise<void>;
}): React.JSX.Element {
  const t = useSurfaceTranslations("header");
  const displayName = user?.name ?? t("fallbackUser");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label={t("userMenu")} />}>
        <Avatar className="size-8"><AvatarFallback className="text-[0.6875rem] font-medium">{getInitials(user)}</AvatarFallback></Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 py-2.5">
            <span className="truncate text-sm font-medium text-foreground" title={user?.name ?? undefined}>{displayName}</span>
            {user?.email ? <span dir="ltr" className="truncate font-mono text-[0.6875rem] leading-4 text-muted-foreground">{user.email}</span> : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
${dropdownNav}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => void onSignOut()}>{t("signOut")}</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
`;
}
