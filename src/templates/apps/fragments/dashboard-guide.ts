export function architectureCardContent(): string {
  return `"use client";
import type * as React from "react";
import { useSurfaceTranslations } from "@/lib/translations";

const CATEGORIES = [
  ["architecture.layerUi", "architecture.uiDescription"],
  ["architecture.layerTransport", "architecture.transportDescription"],
  ["architecture.layerApplication", "architecture.applicationDescription"],
  ["architecture.layerDomain", "architecture.domainDescription"],
  ["architecture.layerVendors", "architecture.vendorsDescription"],
  ["architecture.layerSupporting", "architecture.supportingDescription"],
] as const;

export function ArchitectureCard(): React.JSX.Element {
  const t = useSurfaceTranslations("dashboard");
  return <section className="min-w-0 lg:col-span-7">
    <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("architecture.title")}</h3>
    <dl className="mt-4 divide-y">{CATEGORIES.map(([name, description], index) => <div key={name} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] sm:gap-6">
      <dt className="flex items-baseline gap-2.5 text-sm font-medium">
        <span aria-hidden className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground tabular-nums">{String(index + 1).padStart(2, "0")}</span>
        {t(name)}
      </dt>
      <dd className="text-sm leading-6 text-muted-foreground">{t(description)}</dd>
    </div>)}</dl>
    <p className="mt-4 max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("architecture.description")}</p>
  </section>;
}
`;
}

export function checksCardContent(hasAdminNavigation: boolean): string {
  return `"use client";
import type * as React from "react";
${hasAdminNavigation ? 'import { Link } from "@tanstack/react-router";\nimport { Button } from "@/components/ui/button";' : ""}
import { useSurfaceTranslations } from "@/lib/translations";
import type { DashboardUser } from "../types";

const CHECKS = [
  ["checks.architecture", "bun run check"],
  ["checks.typecheck", "bun run typecheck"],
  ["checks.lint", "bun run lint:all"],
] as const;

export function ChecksCard(${hasAdminNavigation ? "{ user }" : "_props"}: { user?: DashboardUser | null } = {}): React.JSX.Element {
  const t = useSurfaceTranslations("dashboard");
  return <section className="min-w-0 lg:col-span-5">
    <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("checks.title")}</h3>
    <p className="mt-2 max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("checks.instructions")}</p>
    <div className="mt-4 overflow-hidden rounded-md border bg-code">
      {CHECKS.map(([name, command], index) => <div key={name} className={index === 0 ? "px-4 py-3" : "border-t px-4 py-3"}>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t(name)}</p>
        <code className="mt-1 block break-all font-mono text-xs leading-6 text-code-foreground"><span aria-hidden className="select-none text-muted-foreground">$ </span>{command}</code>
      </div>)}
    </div>
    <p className="mt-3 max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("checks.reviewResults")}</p>
    ${hasAdminNavigation ? '{user?.role === "admin" || user?.role === "superAdmin" ? <Button variant="outline" size="sm" className="mt-4" render={<Link to="/admin" />} nativeButton={false}>{t("checks.openAdmin")}</Button> : null}' : ""}
  </section>;
}
`;
}

export function modulesCardContent(hasBilling: boolean): string {
  return `"use client";
import type * as React from "react";
import { useSurfaceTranslations } from "@/lib/translations";
const MODULES = [
  ["@repo/ui", "modules.uiDescription"],
  ["@repo/auth", "modules.authDescription"],
  ["@repo/database", "modules.databaseDescription"],
${hasBilling ? '  ["@repo/billing", "modules.billingDescription"],\n' : ""}  ["apps/web", "modules.webDescription"],
] as const;

export function ModulesCard(): React.JSX.Element {
  const t = useSurfaceTranslations("dashboard");
  return <section className="min-w-0 border-t pt-7">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("modules.title")}</h3>
      <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("modules.summary", { count: ${hasBilling ? 5 : 4} })}</p>
    </div>
    <div className="mt-4 divide-y">{MODULES.map(([name, description]) => <div key={name} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-baseline sm:gap-4">
      <code className="font-mono text-xs leading-6">{name}</code>
      <span className="text-muted-foreground">{t(description)}</span>
      <span className="justify-self-start rounded-full border px-2 py-0.5 text-[0.6875rem] leading-4 text-muted-foreground sm:justify-self-end">{t("modules.included")}</span>
    </div>)}</div>
  </section>;
}
`;
}
