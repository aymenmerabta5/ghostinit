import { file, type TemplateFile } from "../../../shared.js";
import { adminFeatureRoot, type AdminTemplateOptions } from "./model.js";

function featureIndexContent(): string {
  return `"use client";

import { Button } from "@/components/ui/button";
import { CreateUserForm } from "./components/create-user-form";
import { AdminUserFilters } from "./components/filters";
import { AdminUsersResults } from "./components/user-results";
import { useAdminUsers } from "./use-admin-users";
import { useCreateAdminUser } from "./use-create-admin-user";
import { useAdminUserFilters } from "./use-admin-user-filters";
import { useAdminUsersTranslations } from "./use-admin-users-translations";
import {
  formatAdminUsersAccountCount,
} from "./translations";
import type { AdminUsersInitialData } from "./types";

export interface AdminUsersFeatureProps {
  initialData?: AdminUsersInitialData;
}

export function AdminUsersFeature({ initialData }: AdminUsersFeatureProps): React.JSX.Element {
  const translate = useAdminUsersTranslations();
  const admin = useAdminUsers(initialData);
  const filters = useAdminUserFilters({ search: admin.filters.search, isFetching: admin.isFetching, onApply: admin.applyFilters, onClear: admin.clearFilters });
  const accountCount = admin.total !== undefined ? formatAdminUsersAccountCount(translate, admin.total, admin.totalIsExact) : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="ui-stagger flex min-w-0 flex-col gap-2">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{translate("list.title")}</h1>
            <p className="max-w-[60ch] text-[0.9375rem] leading-6 text-muted-foreground">{translate("list.description")}</p>
            {accountCount ? <p className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground tabular-nums">{accountCount}</p> : null}
          </div>
          <Button className="w-auto self-start sm:self-auto" render={<a href="/admin/users/create" />} nativeButton={false}>
            {translate("list.create")}
          </Button>
        </div>
        <div className="ui-rule" aria-hidden="true" />
      </header>

      <AdminUserFilters {...filters} />
      <AdminUsersResults admin={admin} translate={translate} />
    </main>
  );
}

export interface AdminCreateUserFeatureProps {
  onCreated(): void;
}

export function AdminCreateUserFeature({ onCreated }: AdminCreateUserFeatureProps): React.JSX.Element {
  const create = useCreateAdminUser(onCreated);
  return (
    <CreateUserForm
      {...create}
    />
  );
}

export { adminUsersFilterSchema, adminUserRoleSchema, createAdminUserSchema } from "./schema";
export {
  formatAdminUsersAccountCount,
  translateAdminUsersError,
} from "./translations";
export { useAdminUsersTranslations } from "./use-admin-users-translations";
export type { AdminUsersMessageKey, AdminUsersTranslate } from "./translations";
export { DEFAULT_ADMIN_USERS_FILTERS } from "./types";
export type {
  AdminUser,
  AdminUserRole,
  AdminUsersFilterInput,
  AdminUsersFilters,
  AdminUsersInitialData,
  AdminUsersResult,
  CreateAdminUserInput,
} from "./types";
`;
}

function userResultsContent(): string {
  return `"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { AdminUsersPagination } from "./filters";
import { UserTable, UserTableSkeleton } from "./user-table";
import type { useAdminUsers } from "../use-admin-users";
import type { AdminUsersTranslate } from "../translations";

export interface AdminUsersResultsProps {
  admin: ReturnType<typeof useAdminUsers>;
  translate: AdminUsersTranslate;
}

export function AdminUsersResults({ admin, translate }: AdminUsersResultsProps): React.JSX.Element {
  const showEmpty = admin.total !== undefined && !admin.isPending && !admin.queryError && admin.users.length === 0;
  const showTable = admin.total !== undefined && !admin.isPending && !showEmpty;
  const showPagination = admin.total !== undefined && !admin.isPending && !admin.queryError && !showEmpty;
  return (
    <>
      {admin.queryError ? (
        <Alert variant="destructive">
          <AlertTitle>{translate("list.loadErrorTitle")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{admin.queryError}</span>
            {admin.retry ? <Button type="button" size="sm" variant="outline" onClick={() => void admin.retry?.()}>{translate("list.retry")}</Button> : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {admin.mutationError ? (
        <Alert variant="destructive">
          <AlertTitle>{translate("list.saveErrorTitle")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{admin.mutationError}</span>
            <Button type="button" size="sm" variant="outline" onClick={admin.resetMutationError}>{translate("list.dismiss")}</Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {admin.isPending ? (
        <UserTableSkeleton translate={translate} />
      ) : showEmpty ? (
        <Empty className={admin.filters.search ? "border-dashed bg-transparent" : "ui-halo border-dashed bg-transparent"}>
          <EmptyHeader className="max-w-md">
            <EmptyTitle role="heading" aria-level={2}>
              {translate(admin.filters.search ? "list.emptySearchTitle" : "list.emptyTitle")}
            </EmptyTitle>
            <EmptyDescription className="max-w-[52ch]">
              {admin.filters.search
                ? admin.hasMore
                  ? translate("list.emptyLoadedDescription")
                  : translate("list.emptySearchDescription")
                : translate("list.emptyDescription")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center gap-2">
            {admin.filters.search ? (
              admin.hasMore
                ? <Button type="button" variant="outline" onClick={() => admin.nextPage()}>{translate("list.searchNextBatch")}</Button>
                : <Button type="button" variant="outline" onClick={admin.clearFilters}>{translate("list.clearSearch")}</Button>
            ) : (
              <Button render={<a href="/admin/users/create" />} nativeButton={false}>{translate("list.create")}</Button>
            )}
          </EmptyContent>
        </Empty>
      ) : showTable ? (
        <UserTable
          translate={translate}
          users={admin.users}
          total={admin.total}
          totalIsExact={admin.totalIsExact}
          rolePendingId={admin.rolePendingId}
          banPendingId={admin.banPendingId}
          onToggleRole={admin.toggleRole}
          onToggleBanned={admin.toggleBanned}
        />
      ) : null}
      {showPagination ? (
        <AdminUsersPagination
          translate={translate}
          page={admin.filters.page}
          totalPages={admin.totalPages}
          hasMore={admin.hasMore}
          isFetching={admin.isFetching}
          onPrevious={admin.previousPage}
          onNext={admin.nextPage}
        />
      ) : null}
    </>
  );
}
`;
}

function nextPageContent(options: AdminTemplateOptions): string {
  const applicationModule =
    options.mode === "monorepo" ? "@repo/services/application" : "@/server/services/application";
  return `import type * as React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createRequestApplicationForRequest } from "${applicationModule}";
import { AdminUsersFeature } from "@/features/admin-users";
import { DEFAULT_ADMIN_USERS_FILTERS } from "@/features/admin-users/types";
import { RequestOwnedSnapshot } from "@/components/request-owned-snapshot";
import { QueryAuthStatus } from "@/components/query-auth-boundary";

async function AdminUsersData(): Promise<React.JSX.Element> {
  const application = await createRequestApplicationForRequest(new Headers(await headers()));
  const principal = application.principal;
  if (!principal) redirect("/auth/sign-in");
  const scope = { userId: principal.identityUserId, sessionId: principal.sessionId, tenantId: principal.activeOrganizationId, teamId: principal.activeTeamId };
  const data = await application.admin.listUsers(DEFAULT_ADMIN_USERS_FILTERS);
  const initialData = {
    total: data.total,
    users: data.users.map((user) => ({ ...user, identityId: user.id })),
  };
  return <RequestOwnedSnapshot scope={scope}><AdminUsersFeature initialData={initialData} /></RequestOwnedSnapshot>;
}

export default function AdminUsersPage(): React.JSX.Element {
  return <Suspense fallback={<QueryAuthStatus />}><AdminUsersData /></Suspense>;
}
`;
}

export function adminFeatureIndexFile(options: AdminTemplateOptions): TemplateFile {
  return file(`${adminFeatureRoot(options)}/index.tsx`, featureIndexContent());
}

export function adminUserResultsFile(options: AdminTemplateOptions): TemplateFile {
  return file(`${adminFeatureRoot(options)}/components/user-results.tsx`, userResultsContent());
}

export function nextAdminUsersPage(options: AdminTemplateOptions): TemplateFile {
  const appRoot = options.sourceRoot === "src" ? "src/app" : "apps/web/src/app";
  return file(`${appRoot}/admin/users/page.tsx`, nextPageContent(options));
}
