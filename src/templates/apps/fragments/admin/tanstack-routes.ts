import { file, type TemplateFile } from "../../../shared.js";
import type { AdminTemplateOptions } from "./model.js";

function authRouteContent(options: AdminTemplateOptions): string {
  const accessImport =
    options.mode === "monorepo"
      ? `import { isAdminRole } from "@repo/auth/access";`
      : `import { isSingleAdminRole as isAdminRole } from "@/lib/access";`;
  return `import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { requireProtectedRoute } from "@/lib/protected-route";
${accessImport}

export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ context, location }) => {
    const result = await requireProtectedRoute(context.queryClient);
    if (!result.protectedSession.user || !isAdminRole(result.protectedSession.user.role) || result.protectedSession.user.banned === true) {
      throw redirect({ to: "/" });
    }
    if (location.pathname === "/admin") throw redirect({ to: "/admin/users" });
    return result;
  },
  component: AdminRoute,
});

function AdminRoute(): React.JSX.Element {
  return <div className="min-w-0"><Outlet /></div>;
}
`;
}

function usersRouteContent(_options: AdminTemplateOptions): string {
  return `import { Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import { AdminUsersFeature } from "@/features/admin-users";
import { loadInitialAdminUsers } from "@/lib/protected-route";

export const Route = createFileRoute("/admin/users")({
  loader: ({ context }) => loadInitialAdminUsers(context),
  component: AdminUsersPage,
});

function AdminUsersPage(): React.JSX.Element {
  const location = useLocation();
  if (location.pathname !== "/admin/users") return <Outlet />;
  return <AdminUsersFeature />;
}
`;
}
function createRouteContent(): string {
  return `import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCreateUserFeature, useAdminUsersTranslations } from "@/features/admin-users";

export const Route = createFileRoute("/admin/users/create")({ component: AdminCreateUserPage });

function AdminCreateUserPage(): React.JSX.Element {
  const router = useRouter();
  const translate = useAdminUsersTranslations();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="ui-stagger flex flex-col gap-4">
        <Button className="w-auto self-start" variant="ghost" size="sm" render={<Link to="/admin/users" />} nativeButton={false}>
          <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
          {translate("create.back")}
        </Button>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{translate("create.shellTitle")}</h1>
          <p className="max-w-[60ch] text-base leading-7 text-muted-foreground">{translate("create.shellDescription")}</p>
        </div>
      </header>
      <div className="w-full max-w-2xl">
        <AdminCreateUserFeature onCreated={() => void router.navigate({ to: "/admin/users" })} />
      </div>
    </main>
  );
}
`;
}

export function tanstackAdminRouteFiles(options: AdminTemplateOptions): TemplateFile[] {
  const root = options.sourceRoot === "src" ? "src/routes" : "apps/web/src/routes";
  return [
    file(`${root}/admin.tsx`, authRouteContent(options)),
    file(`${root}/admin.users.tsx`, usersRouteContent(options)),
    file(`${root}/admin.users.create.tsx`, createRouteContent()),
  ];
}

export function tanstackAdminDashboardContent(isConvex = false): string {
  return authRouteContent({
    database: isConvex ? "convex" : "postgres",
    framework: "tanstack",
    mode: "monorepo",
    sourceRoot: "apps/web/src",
  });
}

export function tanstackAdminUsersContent(isConvex = false): string {
  return usersRouteContent({
    database: isConvex ? "convex" : "postgres",
    framework: "tanstack",
    mode: "monorepo",
    sourceRoot: "apps/web/src",
  });
}

export function tanstackAdminCreateUserContent(): string {
  return createRouteContent();
}
