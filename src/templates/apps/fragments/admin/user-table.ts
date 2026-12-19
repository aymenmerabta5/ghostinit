import { file, type TemplateFile } from "../../../shared.js";
import { adminFeatureRoot, type AdminTemplateOptions } from "./model.js";

function tableContent(): string {
  return `"use client";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UserRow } from "../user-row";
import {
  formatAdminUsersAccountCount,
} from "../translations";
import type { AdminUsersTranslate } from "../translations";
import type { AdminUser, AdminUserRole } from "../types";

export interface UserTableProps {
  translate: AdminUsersTranslate;
  users: readonly AdminUser[];
  total: number;
  totalIsExact: boolean;
  rolePendingId: string | null;
  banPendingId: string | null;
  onToggleRole(identityId: string, currentRole: AdminUserRole): Promise<boolean>;
  onToggleBanned(identityId: string, currentlyBanned: boolean): Promise<boolean>;
}

export function UserTable({
  users,
  total,
  totalIsExact,
  rolePendingId,
  banPendingId,
  onToggleRole,
  onToggleBanned,
  translate,
}: UserTableProps): React.JSX.Element {
  return (
    <Table>
      <TableCaption>
        <span className="sr-only">{formatAdminUsersAccountCount(translate, total, totalIsExact)}</span>
      </TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead scope="col">{translate("table.account")}</TableHead>
          <TableHead scope="col" className="w-28">{translate("table.role")}</TableHead>
          <TableHead scope="col" className="w-28">{translate("table.status")}</TableHead>
          <TableHead scope="col" className="text-end">{translate("table.actions")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            translate={translate}
            rolePending={user.identityId !== null && rolePendingId === user.identityId}
            banPending={user.identityId !== null && banPendingId === user.identityId}
            onToggleRole={onToggleRole}
            onToggleBanned={onToggleBanned}
          />
        ))}
      </TableBody>
    </Table>
  );
}

export function UserTableSkeleton({ translate }: { translate: AdminUsersTranslate }): React.JSX.Element {
  return (
    <div
      className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-surface"
      role="status"
      aria-busy="true"
      aria-label={translate("table.loading")}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-4 border-b border-border/60 bg-muted/30 px-5 py-3 sm:grid-cols-[minmax(12rem,1fr)_6rem_6rem_11rem]">
        <Skeleton className="h-3.5 w-24 max-w-full" />
        <Skeleton className="hidden h-3.5 w-14 sm:block" />
        <Skeleton className="hidden h-3.5 w-16 sm:block" />
        <Skeleton className="ms-auto h-3.5 w-16" />
      </div>
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 border-b border-border/50 px-5 py-4 last:border-b-0 sm:grid-cols-[minmax(12rem,1fr)_6rem_6rem_11rem]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-32 max-w-full" />
              <Skeleton className="h-3 w-48 max-w-full" />
            </div>
          </div>
          <Skeleton className="hidden h-5 w-14 rounded-full sm:block" />
          <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
          <Skeleton className="ms-auto h-9 w-full sm:w-36" />
        </div>
      ))}
    </div>
  );
}
`;
}

export function adminUserTableFile(options: AdminTemplateOptions): TemplateFile {
  return file(`${adminFeatureRoot(options)}/components/user-table.tsx`, tableContent());
}
