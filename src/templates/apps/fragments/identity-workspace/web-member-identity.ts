import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceMemberIdentityContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { compactIdentityId } from "../access";
${i18n.importLine}

export function MemberIdentity({ userId, name, email, currentUser }: { userId: string; name?: string | null; email?: string | null; currentUser: { id: string; name: string | null } | null }): React.JSX.Element {
${i18n.hookLine}
  const isCurrentUser = currentUser?.id === userId;
  const displayName = (isCurrentUser ? currentUser?.name?.trim() : undefined) || name?.trim() || email?.trim();
  const address = email?.trim() || null;
  const secondaryEmail = address && address !== displayName ? address : null;
  return <div className="min-w-0 space-y-1">
    <p className="truncate text-sm font-medium">{displayName || (isCurrentUser ? t("you") : t("memberLabel"))}{isCurrentUser && displayName ? <span className="ms-2 text-xs font-normal text-muted-foreground">{t("you")}</span> : null}</p>
    {secondaryEmail ? <p dir="ltr" className="truncate text-xs text-muted-foreground">{secondaryEmail}</p> : <code dir="ltr" title={userId} className="block text-xs text-muted-foreground">{compactIdentityId(userId)}</code>}
  </div>;
}
`;
}
