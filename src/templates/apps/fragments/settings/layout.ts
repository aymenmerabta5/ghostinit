import { file, type TemplateFile } from "../../../shared.js";

export function settingsLayoutContent(hasBilling = true, hasIdentityTransport = true): string {
  const billingNavigation = hasBilling ? '  { labelKey: "billing", href: "/billing" },\n' : "";
  const workspaceNavigation = hasIdentityTransport
    ? '  { labelKey: "workspace", href: "/settings/workspace" },\n'
    : "";
  const adminNavigation = hasIdentityTransport ? '  { labelKey: "admin", href: "/admin" },\n' : "";
  const sessionIdentity = hasIdentityTransport
    ? `  const auth = useQueryAuthSession();
  const user = auth?.hasCanonicalApi && !auth.isPending && !auth.error ? auth.currentRequest?.user : null;
`
    : "";
  const visibleNavigation = hasIdentityTransport
    ? `  const visibleNav = nav.filter((item) => item.href !== "/admin" || isAdminRole(user?.role));`
    : `  const visibleNav = nav;`;
  return `"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useSurfaceTranslations } from "@/lib/translations";
${hasIdentityTransport ? 'import { useQueryAuthSession } from "@/components/query-auth-boundary";' : ""}

const nav = [
  { labelKey: "title", href: "/settings" },
${billingNavigation}${workspaceNavigation}${adminNavigation}] as const;
${
  hasIdentityTransport
    ? `
function isAdminRole(role: unknown): boolean {
  return role === "admin" || role === "superAdmin";
}
`
    : ""
}
function isActivePath(pathname: string, href: string): boolean {
  return href === "/settings"
    ? pathname === "/settings" || pathname === "/settings/"
    : pathname === href || pathname.startsWith(href + "/");
}

export default function SettingsLayout({ children }: { children: React.ReactNode; }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const pathname = usePathname();
  const navLabels: Record<string, string> = {
    title: t("title"),
    billing: t("billing"),
    workspace: t("workspace"),
    admin: t("admin"),
  };
${sessionIdentity}${visibleNavigation}
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="flex min-w-0 flex-col gap-8 sm:gap-10">
        <header className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
          <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("description")}</p>
        </header>
        <nav aria-label={t("title")} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border/70">
          {visibleNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative -mb-px inline-flex min-h-10 items-center rounded-sm text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {navLabels[item.labelKey] ?? t(item.labelKey)}
                {active ? <span aria-hidden className="ui-spectral absolute inset-x-0 bottom-0 h-px" /> : null}
              </Link>
            );
          })}
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </main>
  );
}
`;
}

export function settingsLayout(hasBilling = true, hasIdentityTransport = true): TemplateFile {
  return file(
    "apps/web/src/app/settings/layout.tsx",
    settingsLayoutContent(hasBilling, hasIdentityTransport),
  );
}
