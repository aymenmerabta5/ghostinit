import { fullDesktopCapabilities, type DesktopCapabilities, type DesktopMode } from "../model.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";

/**
 * The desktop shell is a window, not a stretched page: one draggable title bar,
 * a persistent navigation rail, a scrollable content well and a status strip.
 */
export function desktopAppShellContent(
  capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(
    capabilities.hasI18n,
    "header",
    nativeI18nImportPath("desktop", mode),
  );
  const i18nImport = capabilities.hasI18n
    ? i18n.importLine.replace("useTranslations", "LocaleSwitcher, useTranslations")
    : "";
  const analyticsImport = capabilities.hasAnalytics
    ? `import { DesktopAnalyticsProvider } from "../../lib/analytics";`
    : "";
  const analyticsOpen = capabilities.hasAnalytics ? "<DesktopAnalyticsProvider>" : "<>";
  const analyticsClose = capabilities.hasAnalytics ? "</DesktopAnalyticsProvider>" : "</>";
  const i18nState = capabilities.hasI18n ? `${i18n.hookLine}\n` : "";
  const translated = (key: string, fallback: string): string =>
    capabilities.hasI18n ? `{t("${key}")}` : fallback;
  const authState = capabilities.hasAuth
    ? `  const { user, isAuthenticated } = useShellIdentity();`
    : "";
  const accountStatus = capabilities.hasAuth
    ? capabilities.hasI18n
      ? `{isAuthenticated ? user?.email : t("notSignedIn")}`
      : `{isAuthenticated ? user?.email : "Not signed in"}`
    : translated("frontendOnly", "Frontend only");
  const sidebarFooter = capabilities.hasAuth
    ? `<div className="flex items-center gap-2.5">
              {isAuthenticated ? <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-[11px] font-semibold text-sidebar-accent-foreground">{(user?.email ?? "?").charAt(0).toUpperCase()}</span> : null}
              <p className="min-w-0 truncate text-xs font-medium text-sidebar-foreground">${accountStatus}</p>
            </div>`
    : `<p className="truncate text-xs text-muted-foreground">${accountStatus}</p>`;
  const versionSuffix = '${branding.version ? ` v${branding.version}` : ""}';
  const i18nSwitcher = capabilities.hasI18n ? "<LocaleSwitcher />" : "";
  const capabilityLine = [
    capabilities.hasApi ? "oRPC + TanStack Query" : translated("localRenderer", "Local renderer"),
    capabilities.hasAuth ? "Better Auth" : translated("noIdentityRuntime", "No identity runtime"),
    ...(capabilities.hasHarness ? [translated("harnessApi", "Agent via /api/agent")] : []),
    "electron-updater",
  ].join(" / ");
  const apiLocation = capabilities.hasApi
    ? `<span className="hidden max-w-[16rem] shrink-0 truncate font-mono text-[10px] sm:inline">{window.desktopBridge.apiUrl}</span>`
    : "";

  return `import { Outlet } from "@tanstack/react-router";
import * as React from "react";
import { ThemeToggle } from "../../components/theme-toggle";
import { BrandWordmark } from "@/components/brand-wordmark";
${i18nImport}
${analyticsImport}

import { useDesktopBranding${capabilities.hasAuth ? ", useShellIdentity" : ""} } from "./queries";
import { WindowControls } from "./window-controls";
import { UpdateAction } from "./update-action";
import { DesktopNavigation } from "./components/navigation";

export function DesktopAppShell() {
${i18nState}${authState}
  const branding = useDesktopBranding();

  return (
    ${analyticsOpen}
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b bg-card ps-4 pe-1.5" style={{ WebkitAppRegion: "drag" } as React.CSSProperties}>
        <div className="flex min-w-0 items-center gap-3">
          <BrandWordmark />
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
          <p className="min-w-0 truncate text-xs text-muted-foreground">{branding.name}${versionSuffix}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
          <UpdateAction />
          ${i18nSwitcher}
          <ThemeToggle />
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <WindowControls />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[232px] shrink-0 flex-col border-e bg-sidebar text-sidebar-foreground md:flex">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4">
            <DesktopNavigation${capabilities.hasAuth ? " isAuthenticated={isAuthenticated}" : ""} />
          </div>
          <div className="border-t border-sidebar-border px-4 py-3">${sidebarFooter}</div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Outlet />
          </div>
          <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t bg-card px-3 text-[11px] text-muted-foreground">
            <span className="truncate">${capabilityLine}</span>
            ${apiLocation}
          </footer>
        </div>
      </div>
    </div>
    ${analyticsClose}
  );
}
`;
}
