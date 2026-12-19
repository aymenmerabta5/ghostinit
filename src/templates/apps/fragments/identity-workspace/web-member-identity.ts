import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceMemberIdentityContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
${i18n.importLine}
import { compactIdentityId } from "../access";

function identityInitials(value: string): string {
  const parts = value.trim().split(/\\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]!.charAt(0) + parts[1]!.charAt(0)).toUpperCase();
  return value.trim().slice(0, 2).toUpperCase() || "?";
}

export function MemberIdentity({ userId, name, email, currentUser }: { userId: string; name?: string | null; email?: string | null; currentUser: { id: string; name: string | null } | null }): React.JSX.Element {
${i18n.hookLine}
  const isCurrentUser = currentUser?.id === userId;
  const displayName = (isCurrentUser ? currentUser?.name?.trim() : undefined) || name?.trim() || email?.trim();
  const address = email?.trim() || null;
  const secondaryEmail = address && address !== displayName ? address : null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.02em] text-muted-foreground">{identityInitials(displayName || address || userId)}</span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm font-medium leading-5">
          <span className="truncate">{displayName || (isCurrentUser ? t("you") : t("memberLabel"))}</span>
          {isCurrentUser && displayName ? <Badge variant="outline" className="px-1.5 py-0 text-[0.625rem] leading-4">{t("you")}</Badge> : null}
        </p>
        {secondaryEmail ? (
          <p dir="ltr" className="truncate text-start text-xs leading-4 text-muted-foreground">{secondaryEmail}</p>
        ) : (
          <code dir="ltr" title={userId} className="block truncate text-start text-xs leading-4 text-muted-foreground">{compactIdentityId(userId)}</code>
        )}
      </div>
    </div>
  );
}
`;
}
