import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";
import { fullDesktopCapabilities, type DesktopCapabilities, type DesktopMode } from "../model.js";

interface NavigationEntry {
  readonly to: string;
  readonly label: string;
  readonly icon: string;
  readonly exact?: boolean;
}

function labelChild(hasI18n: boolean, key: string, english: string): string {
  return hasI18n ? `{t(${JSON.stringify(key)})}` : english;
}

/**
 * One navigable rail shared by every desktop route. Destinations are capability
 * gated at generation time; the component only decides the active state.
 */
export function desktopNavigationContent(
  capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(
    capabilities.hasI18n,
    "header",
    nativeI18nImportPath("desktop", mode),
  );
  const label = (key: string, english: string) => labelChild(capabilities.hasI18n, key, english);
  const primary: NavigationEntry[] = [
    { to: "/", label: label("home", "Home"), icon: "House", exact: true },
    ...(capabilities.hasFeatureFlags
      ? [{ to: "/feature-flags", label: label("featureFlags", "Feature flags"), icon: "Flag" }]
      : []),
  ];
  const account: NavigationEntry[] = [
    ...(capabilities.hasAuth
      ? [{ to: "/dashboard", label: label("dashboard", "Dashboard"), icon: "LayoutDashboard" }]
      : []),
    ...(capabilities.hasHarness
      ? [{ to: "/agent", label: label("agent", "Agent"), icon: "Bot" }]
      : []),
    ...(capabilities.hasMessaging
      ? [{ to: "/messages", label: label("messages", "Messages"), icon: "MessageSquare" }]
      : []),
    ...(capabilities.hasNotifications
      ? [{ to: "/notifications", label: label("notifications", "Notifications"), icon: "Bell" }]
      : []),
    ...(capabilities.hasJobs
      ? [{ to: "/jobs", label: label("jobs", "Jobs"), icon: "Workflow" }]
      : []),
    ...(capabilities.hasBilling
      ? [{ to: "/billing", label: label("billing", "Billing"), icon: "CreditCard" }]
      : []),
    ...(capabilities.hasAdmin
      ? [{ to: "/admin", label: label("admin", "Admin"), icon: "ShieldCheck" }]
      : []),
    ...(capabilities.hasAuth && capabilities.hasApi
      ? [{ to: "/workspace", label: label("workspace", "Workspace"), icon: "Building2" }]
      : []),
    ...(capabilities.hasAuth
      ? [{ to: "/settings", label: label("settings", "Settings"), icon: "Settings2" }]
      : []),
  ];
  const anonymous: NavigationEntry[] = capabilities.hasAuth
    ? [
        { to: "/auth/sign-in", label: label("signIn", "Sign in"), icon: "LogIn" },
        { to: "/auth/sign-up", label: label("signUp", "Sign up"), icon: "UserPlus" },
      ]
    : [];
  const destinations = [...new Set([...primary, ...account, ...anonymous].map(({ to }) => to))];
  const icons = [...new Set([...primary, ...account, ...anonymous].map(({ icon }) => icon))].sort();
  const renderEntry = (entry: NavigationEntry): string =>
    `        <NavLink to="${entry.to}"${entry.exact ? " exact" : ""} icon={<${entry.icon} aria-hidden className="size-4 shrink-0" />}>${entry.label}</NavLink>`;
  const accountList = account.map(renderEntry).join("\n");
  const anonymousList = anonymous.map(renderEntry).join("\n");
  const secondary = account.length > 0 || anonymous.length > 0;
  const identityEntries = capabilities.hasAuth
    ? `      {isAuthenticated ? <>
${accountList}
      </> : <>
${anonymousList}
      </>}`
    : accountList;

  return `import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ${icons.join(", ")} } from "lucide-react";
${i18n.importLine}

type NavDestination = ${destinations.map((to) => JSON.stringify(to)).join(" | ")};

function NavLink({ to, exact = false, icon, children }: { to: NavDestination; exact?: boolean; icon: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const active = exact ? pathname === to : pathname === to || pathname.startsWith(to + "/");
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={"relative flex min-h-9 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sidebar-ring motion-reduce:transition-none " + (active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground")}
    >
      {active ? <span aria-hidden className="ui-spectral absolute inset-y-2 start-0 w-0.5 rounded-full" /> : null}
      {icon}
      <span className="min-w-0 truncate">{children}</span>
    </Link>
  );
}

export function DesktopNavigation(${capabilities.hasAuth ? "{ isAuthenticated }: { isAuthenticated: boolean }" : ""}): React.JSX.Element {
${i18n.hookLine}
  return (
    <nav aria-label={${i18n.value("primaryNavigation", "Primary navigation")}} className="flex flex-col gap-1">
${primary.map(renderEntry).join("\n")}
${secondary ? '      <div aria-hidden className="ui-rule my-3" />' : ""}
${identityEntries}
    </nav>
  );
}
`;
}
