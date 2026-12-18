import type { MarketingLayout, MarketingOptions, RouterType } from "./shared.js";

export function projectPreviewFragment(
  router: RouterType,
  options: MarketingOptions,
  layout: MarketingLayout,
): string {
  const app = router === "next" ? "app" : "routes";
  const rows = [
    { path: layout === "single" ? `src/${app}/` : `apps/web/src/${app}/`, key: "routes" },
    {
      path: layout === "single" ? "src/components/" : "apps/web/src/components/",
      key: "components",
    },
    { path: layout === "single" ? "src/platform/ui/" : "packages/ui/", key: "design" },
    ...(options.hasAuth || options.hasApi || options.database === "postgres"
      ? [{ path: layout === "single" ? "src/server/" : "packages/modules/", key: "server" }]
      : []),
    ...(options.database === "convex" ? [{ path: "convex/", key: "database" }] : []),
    ...(options.hasHarness
      ? [{ path: layout === "single" ? "agent/" : "apps/harness/", key: "agent" }]
      : []),
  ];
  const renderedRows = rows
    .map(({ path, key }) => `{ path: "${path}", label: t("preview.${key}") },`)
    .join("\n");

  return `<figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-surface">
          <figcaption className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3.5 sm:px-6">
            <span className="flex min-w-0 items-center gap-2.5">
              <FolderTree className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="truncate text-sm font-medium">{t("preview.title")}</span>
            </span>
            <span className="hidden truncate font-mono text-[0.7rem] leading-5 text-muted-foreground sm:block" dir="ltr">__PROJECT_NAME__/</span>
          </figcaption>
          <div className="px-5 py-2 sm:px-6">
            <dl className="divide-y divide-border/70">
              {[
${renderedRows}
              ].map(({ path, label }) => (
                <div key={path} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
                  <dt className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary/70" />
                    <code dir="ltr" className="min-w-0 break-all font-mono text-[0.8125rem] leading-5 text-foreground">{path}</code>
                  </dt>
                  <dd className="text-end text-xs leading-5 text-muted-foreground">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="border-t border-border/70 bg-muted/20 px-5 py-3 text-xs leading-5 text-muted-foreground sm:px-6">{t("preview.source")}</p>
        </figure>`;
}

export function designPreviewFragment(): string {
  return `<figure className="flex flex-col gap-7 rounded-xl border border-border bg-card p-6 shadow-surface sm:p-8">
            <figcaption className="space-y-2.5">
              <h3 className="text-xl font-semibold leading-snug tracking-tight">{t("single.tokensTitle")}</h3>
              <p className="max-w-[44ch] text-sm leading-6 text-muted-foreground">{t("single.tokensDescription")}</p>
            </figcaption>
            <div className="grid grid-cols-[1.15fr_1fr_0.85fr] items-end gap-3">
              <div className="space-y-2.5"><div className="h-24 rounded-md border border-border bg-background" /><p className="text-xs text-muted-foreground">{t("preview.canvas")}</p><code dir="ltr" className="block font-mono text-[0.7rem] leading-5 text-foreground">--background</code></div>
              <div className="space-y-2.5"><div className="h-20 rounded-md border border-border bg-card shadow-control" /><p className="text-xs text-muted-foreground">{t("preview.surface")}</p><code dir="ltr" className="block font-mono text-[0.7rem] leading-5 text-foreground">--card</code></div>
              <div className="space-y-2.5"><div className="h-28 rounded-md border border-primary/40 bg-primary" /><p className="text-xs text-muted-foreground">{t("preview.accent")}</p><code dir="ltr" className="block font-mono text-[0.7rem] leading-5 text-foreground">--primary</code></div>
            </div>
          </figure>`;
}
