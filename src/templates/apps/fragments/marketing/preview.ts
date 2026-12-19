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

  return `<figure className="ui-frame relative min-w-0 rounded-lg border border-border bg-card shadow-surface">
          <div aria-hidden className="ui-spectral h-0.5 w-full rounded-t-lg" />
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border/70 px-5 py-3.5 sm:px-6">
            <span className="text-sm font-medium tracking-[-0.01em]">{t("preview.title")}</span>
            <span className="font-mono text-[0.6875rem] leading-5 text-muted-foreground" dir="ltr">__PROJECT_NAME__/</span>
          </figcaption>
          <dl className="px-5 sm:px-6">
            {[
${renderedRows}
            ].map(({ path, label }, index) => (
              <div key={path} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 border-b border-border/50 py-3 last:border-b-0">
                <dt className="flex min-w-0 items-baseline gap-3">
                  <span aria-hidden className="font-mono text-[0.625rem] leading-5 tabular-nums text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                  <code dir="ltr" className="min-w-0 break-all font-mono text-[0.8125rem] leading-5 text-foreground">{path}</code>
                </dt>
                <dd className="text-end text-xs leading-5 text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
          <p className="flex items-center gap-2.5 border-t border-border/70 bg-muted/20 px-5 py-3 text-xs leading-5 text-muted-foreground sm:px-6">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
            {t("preview.source")}
          </p>
        </figure>`;
}

export function designPreviewFragment(): string {
  return `<figure className="min-w-0 space-y-5">
            <figcaption className="space-y-2">
              <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("single.tokensTitle")}</h3>
              <p className="max-w-[44ch] text-sm leading-6 text-muted-foreground">{t("single.tokensDescription")}</p>
            </figcaption>
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border">
              <div className="space-y-3 bg-card p-3">
                <div aria-hidden className="h-20 rounded-sm border border-border bg-background" />
                <p className="text-xs leading-5">{t("preview.canvas")}</p>
                <code dir="ltr" className="block font-mono text-[0.6875rem] leading-4 text-muted-foreground">--background</code>
              </div>
              <div className="space-y-3 bg-card p-3">
                <div aria-hidden className="h-20 rounded-sm border border-border bg-card shadow-control" />
                <p className="text-xs leading-5">{t("preview.surface")}</p>
                <code dir="ltr" className="block font-mono text-[0.6875rem] leading-4 text-muted-foreground">--card</code>
              </div>
              <div className="space-y-3 bg-card p-3">
                <div aria-hidden className="h-20 rounded-sm bg-primary" />
                <p className="text-xs leading-5">{t("preview.accent")}</p>
                <code dir="ltr" className="block font-mono text-[0.6875rem] leading-4 text-muted-foreground">--primary</code>
              </div>
            </div>
          </figure>`;
}
