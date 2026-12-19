import { file, type TemplateFile } from "../../../shared.js";
import type { DesktopMode } from "../model.js";
import { desktopKernelSpecifier, desktopOrpcSpecifier } from "./specifiers.js";
import { desktopAdminUsersSource } from "./admin-users.js";
import { desktopAdminOverviewSource } from "./admin-overview.js";
import { desktopAdminCreateFeatureFiles } from "./admin-create-feature.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";

function boundary(source: string, marker: string, label: string, from = 0): number {
  const index = source.indexOf(marker, from);
  if (index < 0) throw new Error(`Desktop admin extraction could not find ${label}`);
  return index;
}

function replaceRequired(
  source: string,
  search: string | RegExp,
  replacement: string,
  label: string,
): string {
  const next = source.replace(search, replacement);
  if (next === source) throw new Error(`Desktop admin extraction could not replace ${label}`);
  return next;
}

function assertNoDataLayer(source: string, label: string): string {
  for (const marker of [
    "useQuery(",
    "useMutation(",
    "useQueryClient(",
    "orpc.",
    "desktopQueryOptions",
    "createFileRoute",
  ]) {
    if (source.includes(marker))
      throw new Error(`Desktop admin extraction left ${marker} inside ${label}`);
  }
  return source;
}

function withoutDataImports(source: string, label: string): string {
  if (!/^import.*(?:@tanstack\/react-query|desktopQueryOptions).*;\n/m.test(source)) {
    throw new Error(`Desktop admin extraction found no data imports in ${label}`);
  }
  let result = source.replace(
    /^import.*(?:@tanstack\/react-query|desktopQueryOptions|import type \{ AdminUser \}).*;\n/gm,
    "",
  );
  if (/^import.*(?:@tanstack\/react-query|desktopQueryOptions).*;\n/m.test(result)) {
    throw new Error(`Desktop admin extraction left data imports in ${label}`);
  }
  if (!result.includes("export const Route = createFileRoute(")) {
    throw new Error(`Desktop admin extraction found no route export in ${label}`);
  }
  result = result.replace(/export const Route = createFileRoute\([^]*?\}\);\n\n/, "");
  result = replaceRequired(
    result,
    "import { createFileRoute, Link }",
    "import { Link }",
    `the ${label} router import`,
  );
  result = result.replace(/^import type \{ AdminUser \}[^;]*;\n/gm, "");
  if (result.includes("createFileRoute")) {
    throw new Error(`Desktop admin extraction left createFileRoute in ${label}`);
  }
  return result;
}

export function desktopAdminFeatureFiles(mode: DesktopMode, hasI18n: boolean): TemplateFile[] {
  const root = `${mode === "single" ? "src" : "apps/desktop/src"}/renderer/features/admin-users`;
  const i18n = nativeI18nTemplate(hasI18n, "adminUsers", nativeI18nImportPath("desktop", mode));
  let users = desktopAdminUsersSource(false, mode, hasI18n);
  const rowStart = boundary(users, "function AdminUserActions(", "the admin row start");
  const rowEnd = boundary(users, "function AdminUsersPage()", "the admin row end", rowStart);
  if (rowEnd <= rowStart) throw new Error("Desktop admin extraction found an empty admin row");
  const row = users.slice(rowStart, rowEnd);
  const setupStart = boundary(row, "  const queryClient =", "the admin row setup start");
  const setupEnd = boundary(row, "  return <div", "the admin row setup end", setupStart);
  let setup = row.slice(setupStart, setupEnd);
  setup = replaceRequired(
    setup,
    "  const queryClient = useQueryClient();",
    "  const { changeRole, changeBan, refresh } = useAdminRowMutations();",
    "the admin row query client",
  );
  setup = replaceRequired(
    setup,
    "  const changeRole = useMutation(orpc.adminUsers.changeRole.mutationOptions());\n",
    "",
    "the admin row changeRole mutation",
  );
  setup = replaceRequired(
    setup,
    "  const changeBan = useMutation(orpc.adminUsers.setBanned.mutationOptions());\n",
    "",
    "the admin row changeBan mutation",
  );
  setup = replaceRequired(
    setup,
    'await queryClient.invalidateQueries({ queryKey: orpc.adminUsers.list.key({ type: "query" }) });',
    "await refresh();",
    "the admin row refresh",
  );
  const rowView = `import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { AdminUser } from "../model";
import type { AdminUserActionState } from "../use-admin-user-actions";
${i18n.importLine}
export function AdminUserActionsView({ user, state }: { user: AdminUser; state: AdminUserActionState }): React.JSX.Element {
${i18n.hookLine}
  const { pending, operationError, run } = state;
${row.slice(setupEnd)}`;
  users = users.slice(0, rowStart) + users.slice(rowEnd);
  const dataStart = boundary(users, "  const session = useQuery(", "the admin users data start");
  const dataEnd = boundary(users, "  if (authPending)", "the admin users data end", dataStart);
  const data = users.slice(dataStart, dataEnd);
  users = withoutDataImports(
    users.slice(0, dataStart) +
      "  const { authPending, role, data, error, loading } = useAdminUsersData();\n\n" +
      users.slice(dataEnd),
    "the admin users screen",
  );
  users = replaceRequired(
    users,
    "function AdminUsersPage()",
    "export function AdminUsersScreen()",
    "the admin users page name",
  );
  users = replaceRequired(
    users,
    'import * as React from "react";\n',
    'import { useAdminUsersData } from "./queries";\nimport { AdminUserActions } from "./user-actions";\n',
    "the admin users imports",
  );
  let overview = desktopAdminOverviewSource(false, mode, hasI18n);
  const identityStart = boundary(
    overview,
    "  const session = useQuery(",
    "the admin overview identity start",
  );
  const identityEnd = boundary(
    overview,
    "  if (isPending)",
    "the admin overview identity end",
    identityStart,
  );
  overview = withoutDataImports(
    overview.slice(0, identityStart) +
      "  const { role, isPending } = useAdminIdentity();\n" +
      overview.slice(identityEnd),
    "the admin overview screen",
  );
  overview = replaceRequired(
    overview,
    "function AdminPage()",
    "export function AdminOverviewScreen()",
    "the admin overview page name",
  );
  overview = replaceRequired(
    overview,
    'import { Link } from "@tanstack/react-router";',
    'import { Link } from "@tanstack/react-router";\nimport { useAdminIdentity } from "./queries";',
    "the admin overview imports",
  );
  return [
    file(`${root}/model.ts`, `export type { AdminUser } from "${desktopKernelSpecifier(mode)}";\n`),
    file(
      `${root}/queries.ts`,
      `import { useQuery } from "@tanstack/react-query";
import { desktopQueryOptions, orpc } from "${desktopOrpcSpecifier(mode)}";
import type { AdminUser } from "./model";
export function useAdminIdentity() {
  const session = useQuery(desktopQueryOptions.me());
  return { isPending: session.isPending, role: session.data?.user?.banned ? null : session.data?.user?.role };
}
export function useAdminUsersData() {
${data}
  return { authPending, role, data, error, loading };
}
`,
    ),
    file(
      `${root}/mutations.ts`,
      `import { useMutation, useQueryClient } from "@tanstack/react-query";
import { orpc } from "${desktopOrpcSpecifier(mode)}";
export function useAdminRowMutations() {
  const queryClient = useQueryClient();
  const changeRole = useMutation(orpc.adminUsers.changeRole.mutationOptions());
  const changeBan = useMutation(orpc.adminUsers.setBanned.mutationOptions());
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.adminUsers.list.key({ type: "query" }) });
  return { changeRole, changeBan, refresh };
}
export function useCreateAdminUserMutation() { return useMutation(orpc.adminUsers.create.mutationOptions()); }
`,
    ),
    file(
      `${root}/use-admin-user-actions.ts`,
      `import * as React from "react";
import { useAdminRowMutations } from "./mutations";
import type { AdminUser } from "./model";
export function useAdminUserActions(user: AdminUser) {
${setup}
  return { pending, operationError, run };
}
export type AdminUserActionState = ReturnType<typeof useAdminUserActions>;
`,
    ),
    file(
      `${root}/components/user-actions-view.tsx`,
      assertNoDataLayer(rowView, "the admin row view"),
    ),
    file(
      `${root}/user-actions.tsx`,
      `import type * as React from "react";
import { useAdminUserActions } from "./use-admin-user-actions";
import { AdminUserActionsView } from "./components/user-actions-view";
import type { AdminUser } from "./model";
export function AdminUserActions({ user }: { user: AdminUser }): React.JSX.Element {
  return <AdminUserActionsView user={user} state={useAdminUserActions(user)} />;
}
`,
    ),
    file(`${root}/screen.tsx`, assertNoDataLayer(users, "the admin users screen")),
    file(`${root}/overview-screen.tsx`, assertNoDataLayer(overview, "the admin overview screen")),
    ...desktopAdminCreateFeatureFiles(root, mode, hasI18n),
  ];
}
