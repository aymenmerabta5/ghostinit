import { file, type TemplateFile } from "../../../shared.js";
import { webSettingsFeatureFiles } from "./feature.js";

type SettingsMode = "monorepo" | "single";

function requestUserImports(isConvex: boolean, mode: SettingsMode): string {
  const authModule = mode === "monorepo" ? "@repo/auth" : "@/server/auth";
  return isConvex
    ? `import { getRequestUser } from "${authModule}";`
    : `import { getRequestHeaders } from "@tanstack/react-start/server";
import { getRequestUser } from "${authModule}";`;
}

function requestUserServerFn(isConvex: boolean): string {
  return isConvex
    ? `const getRequestUserFn = createServerFn({ method: "GET" }).handler(async () => getRequestUser());`
    : `const getRequestUserFn = createServerFn({ method: "GET" }).handler(async () => getRequestUser(getRequestHeaders()));`;
}

function securitySectionContent(hasEmail = true): string {
  if (!hasEmail) {
    return `"use client";
import type * as React from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";

export function SecurityNavigationSection(): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  return <section className="flex min-w-0 flex-col gap-4">
    <header className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("security.title")}</h2>
      <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("security.oauthOnlyDescription")}</p>
    </header>
    <Button className="w-auto self-start" variant="outline" render={<Link to="/dashboard" />} nativeButton={false}>{t("security.returnDashboard")}</Button>
  </section>;
}
`;
  }
  return `"use client";
import type * as React from "react";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSurfaceTranslations } from "@/lib/translations";

type SettingsAction = "/2fa" | "/dashboard";
const SETTINGS_ACTIONS = [
  { labelKey: "security.twoFactor", value: "/2fa" },
  { labelKey: "security.dashboard", value: "/dashboard" },
] as const satisfies readonly {
  labelKey: "security.twoFactor" | "security.dashboard";
  value: SettingsAction;
}[];

function isSettingsAction(value: unknown): value is SettingsAction {
  return value === "/2fa" || value === "/dashboard";
}

export function SecurityNavigationSection(): React.JSX.Element {
  const navigate = useNavigate();
  const t = useSurfaceTranslations("settings");
  const [action, setAction] = useState<SettingsAction>("/2fa");
  const securityActions = SETTINGS_ACTIONS.map((action) => ({
    label: t(action.labelKey), value: action.value,
  }));
  return <div className="grid gap-10 xl:grid-cols-2 xl:gap-0">
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("security.title")}</h2>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("security.description")}</p>
      </header>
      <Field>
        <FieldLabel id="settings-action-label" htmlFor="settings-action">{t("security.actionLabel")}</FieldLabel>
        <Select items={securityActions} value={action} onValueChange={(value) => { if (isSettingsAction(value)) setAction(value); }}>
          <SelectTrigger id="settings-action" aria-labelledby="settings-action-label" aria-describedby="settings-action-description"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{securityActions.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <FieldDescription id="settings-action-description">{t("security.actionDescription")}</FieldDescription>
      </Field>
      <Button className="w-auto self-start" variant="outline" onClick={() => void navigate({ to: action })}>{t("security.openDestination")}</Button>
    </section>
    <section className="min-w-0 border-t border-border/60 pt-10 xl:border-s xl:border-t-0 xl:ps-10 xl:pt-0">
      <Empty className="items-start border-0 bg-transparent p-0 text-start">
        <EmptyHeader className="items-start text-start">
          <EmptyTitle>{t("security.connectedAccountsTitle")}</EmptyTitle>
          <EmptyDescription>{t("security.connectedAccountsDescription")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="items-start">
          <Button variant="outline" render={<Link to="/dashboard" />} nativeButton={false}>{t("security.returnDashboard")}</Button>
        </EmptyContent>
      </Empty>
    </section>
  </div>;
}
`;
}

export function tanstackSettingsPageContent(
  isConvex = false,
  mode: SettingsMode = "monorepo",
  hasIdentityTransport = true,
  hasBilling = true,
): string {
  const billingAction = hasBilling
    ? '<Link to="/billing" className="relative -mb-px inline-flex min-h-10 items-center rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">{t("billing")}</Link>'
    : "";
  const workspaceAction = hasIdentityTransport
    ? '<Link to="/settings/workspace" className="relative -mb-px inline-flex min-h-10 items-center rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">{t("workspace")}</Link>'
    : "";
  return `import type * as React from "react";
import { createFileRoute, Link, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
${requestUserImports(isConvex, mode)}
import { SettingsController } from "@/features/settings/settings-controller";
import { useSurfaceTranslations } from "@/lib/translations";

${requestUserServerFn(isConvex)}

export const Route = createFileRoute("/settings")({
  beforeLoad: async () => {
    const user = await getRequestUserFn();
    if (!user) throw redirect({ to: "/auth/sign-in" });
    return { user };
  },
  component: SettingsPage,
});

function SettingsPage(): React.JSX.Element {
  const location = useLocation();
  const t = useSurfaceTranslations("settings");
  if (location.pathname !== "/settings" && location.pathname !== "/settings/") return <Outlet />;
  return <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="flex min-w-0 flex-col gap-8 sm:gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("description")}</p>
      </header>
      <nav aria-label={t("title")} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border/70">
        <span aria-current="page" className="relative -mb-px inline-flex min-h-10 items-center text-sm font-medium text-foreground">{t("title")}<span aria-hidden className="ui-spectral absolute inset-x-0 bottom-0 h-px" /></span>
        <Link to="/dashboard" className="relative -mb-px inline-flex min-h-10 items-center rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">{t("dashboard")}</Link>
        ${workspaceAction}
        ${billingAction}
      </nav>
      <SettingsController />
    </div>
  </main>;
}
`;
}

export function tanstackSettingsFeatureFiles(
  mode: SettingsMode = "monorepo",
  hasIdentityTransport = true,
  hasEmail = true,
  hasPasskey = true,
): TemplateFile[] {
  return webSettingsFeatureFiles(
    mode === "monorepo" ? "apps/web/src" : "src",
    "tanstack",
    hasIdentityTransport,
    hasEmail,
    hasPasskey,
    securitySectionContent(hasEmail),
  );
}

export function settingsPageContent(
  router: "next" | "tanstack" = "next",
  isConvex = false,
  hasBilling = true,
): string {
  return tanstackSettingsPageContent(
    isConvex,
    router === "tanstack" ? "monorepo" : "monorepo",
    true,
    hasBilling,
  );
}

export function tanstackSettingsPage(
  isConvex = false,
  mode: SettingsMode = "monorepo",
  hasIdentityTransport = true,
  hasBilling = true,
): TemplateFile {
  return file(
    mode === "monorepo" ? "apps/web/src/routes/settings.tsx" : "src/routes/settings.tsx",
    tanstackSettingsPageContent(isConvex, mode, hasIdentityTransport, hasBilling),
  );
}
