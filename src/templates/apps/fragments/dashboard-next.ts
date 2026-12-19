import type { TemplateFile } from "../../shared.js";
import { tanstackDashboardFeatureFiles } from "./dashboard-tanstack.js";

function nextLinkContent(content: string): string {
  const linkImport = 'import { Link } from "@tanstack/react-router";';
  const hasImport = content.includes(linkImport);
  const hasTarget = content.includes("<Link to=");
  if (!hasImport && !hasTarget) return content;
  if (!hasImport) {
    throw new Error("Dashboard feature has Link targets without the TanStack Link import");
  }
  if (!hasTarget) {
    throw new Error("Dashboard feature has the TanStack Link import without any Link targets");
  }
  return content
    .replace(linkImport, 'import Link from "next/link";')
    .replaceAll("<Link to=", "<Link href=");
}

/** Dashboard presentation is identical across routers; only Link composition differs. */
export function nextDashboardFeatureFiles(
  hasBilling = true,
  hasAdminNavigation = true,
): TemplateFile[] {
  return tanstackDashboardFeatureFiles(hasBilling, hasAdminNavigation).map((entry) => ({
    ...entry,
    content: nextLinkContent(entry.content),
  }));
}

export function nextDashboardPageContent(isConvex = false): string {
  return `import type * as React from "react";
import { cache, Suspense } from "react";
${isConvex ? "" : 'import { headers } from "next/headers";'}
import { redirect } from "next/navigation";
import { getRequestUser } from "@repo/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardView } from "@/features/dashboard/dashboard-view";

const getCachedSession = cache(async () => {
  const user = await getRequestUser(${isConvex ? "" : "await headers()"});
  return user ? { user } : null;
});

async function DashboardContent(): Promise<React.JSX.Element> {
  const session = await getCachedSession();
  if (!session?.user) redirect("/auth/sign-in");
  return <DashboardView user={{
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  }} />;
}

function DashboardSkeleton(): React.JSX.Element {
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="space-y-3 border-b pb-6"><Skeleton className="h-9 w-56 max-w-full" /><Skeleton className="h-4 w-80 max-w-full" /></div>
    <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-44 rounded-lg lg:col-span-7" /><Skeleton className="h-44 rounded-lg lg:col-span-5" /></div>
    <Skeleton className="h-16 rounded-lg" />
  </div>;
}

export default function DashboardPage(): React.JSX.Element {
  return <main className="min-h-[calc(100dvh-4rem)] bg-background text-foreground">
    <Suspense fallback={<DashboardSkeleton />}><DashboardContent /></Suspense>
  </main>;
}
`;
}
