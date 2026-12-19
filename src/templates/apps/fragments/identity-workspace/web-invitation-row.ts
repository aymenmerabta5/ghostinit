import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceInvitationRowContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
${i18n.importLine}
import type { IdentityInvitation } from "../types";

interface InvitationRowProps {
  invitation: IdentityInvitation;
  pending: boolean;
  canAccept: boolean;
  canCancel: boolean;
  onAccept(): void;
  onCancel(): void;
}

function emailInitials(email: string): string {
  return email.trim().slice(0, 2).toUpperCase() || "?";
}

export function InvitationRow({
  invitation,
  pending,
  canAccept,
  canCancel,
  onAccept,
  onCancel,
}: InvitationRowProps): React.JSX.Element {
${i18n.hookLine}
  const role = t(
    invitation.role === "owner"
      ? "roles.owner"
      : invitation.role === "admin"
        ? "roles.admin"
        : "roles.member",
  );
  const status = t(
    invitation.status === "pending"
      ? "statuses.pending"
      : invitation.status === "accepted"
        ? "statuses.accepted"
        : invitation.status === "expired"
          ? "statuses.expired"
          : "statuses.cancelled",
  );
  const statusVariant = invitation.status === "pending" ? "secondary" : invitation.status === "accepted" ? "default" : "outline";
  const roleVariant = invitation.role === "owner" ? "default" : invitation.role === "admin" ? "secondary" : "outline";
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.02em] text-muted-foreground">{emailInitials(invitation.email)}</span>
        <div className="flex min-w-0 flex-col gap-1">
          <p dir="ltr" className="min-w-0 truncate text-start text-sm font-medium leading-5">{invitation.email}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={roleVariant}>{role}</Badge>
            <Badge variant={statusVariant}>{status}</Badge>
          </div>
        </div>
      </div>
      {invitation.status === "pending" ? (
        <div className="flex flex-wrap gap-2">
          {canAccept ? <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onAccept}>${i18n.child("accept")}</Button> : null}
          {canCancel ? <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={onCancel}>${i18n.child("cancel")}</Button> : null}
        </div>
      ) : null}
    </li>
  );
}
`;
}
