import { file, type TemplateFile } from "../../../shared.js";
import type { AdminTemplateOptions } from "./model.js";

function layoutContent(options: AdminTemplateOptions): string {
  const loadingFallback = `<div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-8 sm:px-8 lg:px-10" aria-busy="true">
        <div className="h-8 w-56 max-w-full rounded-md bg-muted/60" />
        <div className="h-4 w-80 max-w-full rounded bg-muted/40" />
        <div className="mt-2 h-64 rounded-lg border border-border/60 bg-muted/20" />
      </div>`;
  if (options.database === "convex") {
    const authImport = options.mode === "monorepo" ? "@repo/auth" : "@/server/auth";
    const accessImport =
      options.mode === "monorepo"
        ? `import { isAdminRole } from "@repo/auth/access";`
        : `import { isSingleAdminRole as isAdminRole } from "@/lib/access";`;
    return `import { redirect } from "next/navigation";
import type * as React from "react";
import { Suspense } from "react";
import { getRequestUser } from "${authImport}";
${accessImport}

async function AuthorizedAdminLayout({ children }: { children: React.ReactNode }): Promise<React.JSX.Element> {
  const user = await getRequestUser();
  if (!user || !isAdminRole(user.role) || user.banned === true) redirect("/");
  return <div className="min-w-0">{children}</div>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <Suspense fallback={${loadingFallback}}>
      <AuthorizedAdminLayout>{children}</AuthorizedAdminLayout>
    </Suspense>
  );
}
`;
  }
  const authImport = options.mode === "monorepo" ? "@repo/auth" : "@/server/auth";
  const accessImport =
    options.mode === "monorepo"
      ? `import { isAdminRole } from "@repo/auth/access";`
      : `import { isSingleAdminRole as isAdminRole } from "@/lib/access";`;
  return `import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type * as React from "react";
import { Suspense } from "react";
import { auth } from "${authImport}";
${accessImport}

async function AuthorizedAdminLayout({ children }: { children: React.ReactNode }): Promise<React.JSX.Element> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user || !isAdminRole(session.user.role) || session.user.banned === true) redirect("/");
  return <div className="min-w-0">{children}</div>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <Suspense fallback={${loadingFallback}}>
      <AuthorizedAdminLayout>{children}</AuthorizedAdminLayout>
    </Suspense>
  );
}
`;
}

export function adminLayoutFile(options: AdminTemplateOptions): TemplateFile {
  const root = options.sourceRoot === "src" ? "src/app" : "apps/web/src/app";
  return file(`${root}/admin/layout.tsx`, layoutContent(options));
}
