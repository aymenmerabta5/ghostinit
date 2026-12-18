import { designPreviewFragment, projectPreviewFragment } from "./preview.js";
import {
  noMarketingCapabilities,
  sharedFoundation,
  sharedWhyHeader,
  type MarketingLayout,
  type MarketingOptions,
  type RouterType,
} from "./shared.js";

export function marketingHeroFragment(
  router: RouterType,
  options: MarketingOptions = noMarketingCapabilities,
  layout: MarketingLayout = "monorepo",
): string {
  const description = router === "next" ? "hero.descriptionNext" : "hero.descriptionTanstack";
  const linkProp = router === "next" ? "href" : "to";
  const primary = options.hasAuth
    ? `<Link ${linkProp}="/auth/sign-up" />`
    : '<a href="#quick-start" />';
  const secondary =
    layout === "monorepo"
      ? `<Button size="lg" variant="outline" render={<a href="https://github.com/aymenmerabta5/ghostinit" target="_blank" rel="noreferrer" />} nativeButton={false}>{t("hero.secondaryCta")}<ArrowUpRight data-icon="inline-end" aria-hidden /></Button>`
      : options.hasAuth
        ? `<Button size="lg" variant="outline" render={<Link ${linkProp}="/auth/sign-in" />} nativeButton={false}>{t("single.signIn")}</Button>`
        : "";
  return `<section className="relative isolate overflow-hidden rounded-xl border border-border bg-card px-5 py-10 shadow-surface sm:px-8 sm:py-14 lg:px-12 lg:py-16">
        <div aria-hidden className="ui-grid-field ui-grid-field-fade pointer-events-none absolute inset-0 -z-10" />
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div className="flex min-w-0 flex-col items-start gap-6">
            <p className="ui-reveal-item flex items-center gap-2.5 font-mono text-[0.7rem] leading-5 text-muted-foreground">
              <span aria-hidden className="h-px w-6 bg-primary" />{t("hero.eyebrow")}
            </p>
            <h1 className="ui-reveal-item text-[2.6rem] font-semibold leading-[1.02] sm:text-[3.4rem] lg:text-[4rem]" style={{ "--ui-delay": "40ms" } as React.CSSProperties}>
              <span className="block">{t("hero.title")}</span>
              <span className="block text-primary">{t("hero.titleAccent")}</span>
            </h1>
            <p className="ui-reveal-item max-w-[44ch] text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8" style={{ "--ui-delay": "110ms" } as React.CSSProperties}>{t("${description}")}</p>
            <div className="ui-reveal-item flex flex-wrap items-center gap-3" style={{ "--ui-delay": "180ms" } as React.CSSProperties}>
              <Button size="lg" render={${primary}} nativeButton={false}>{t("${options.hasAuth ? "hero.primaryCta" : "single.quickStartTitle"}")}<ArrowRight className="rtl:rotate-180" data-icon="inline-end" aria-hidden /></Button>
              ${secondary}
            </div>
          </div>
          <div className="ui-reveal-item min-w-0" style={{ "--ui-delay": "250ms" } as React.CSSProperties}>
            ${projectPreviewFragment(router, options, layout)}
          </div>
        </div>
      </section>`;
}

export function marketingFeaturesFragment(
  router: RouterType,
  options: MarketingOptions = noMarketingCapabilities,
  layout: MarketingLayout = "monorepo",
): string {
  const framework = router === "next" ? "Next" : "Tanstack";
  const foundation =
    layout === "single"
      ? `<article className="border-s-2 border-primary/60 ps-5">
              <h3 className="text-xl font-semibold leading-snug tracking-tight">{t("single.flatTitle")}</h3>
              <p className="mt-2.5 max-w-[52ch] text-sm leading-6 text-muted-foreground">{t("single.flatDescription${framework}")}</p>
            </article>`
      : sharedFoundation;
  const capabilities = [
    ...(options.hasAuth
      ? [{ title: "single.authTitle", description: `single.authDescription${framework}` }]
      : []),
    ...(options.hasApi
      ? [{ title: "features.apiTitle", description: `features.apiDescription${framework}` }]
      : []),
    ...(options.hasBilling
      ? [{ title: "single.billingTitle", description: "single.billingDescription" }]
      : []),
  ];
  const capabilityRows =
    capabilities.length === 0
      ? ""
      : `<dl className="divide-y divide-border/70 border-t border-border">
              {[
${capabilities.map(({ title, description }) => `{ title: t("${title}"), description: t("${description}") },`).join("\n")}
              ].map(({ title, description }) => (
                <div key={title} className="grid gap-1.5 py-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-8">
                  <dt className="flex items-start gap-2.5 text-sm font-semibold leading-6 text-foreground"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />{title}</dt>
                  <dd className="max-w-[52ch] text-sm leading-6 text-muted-foreground">{description}</dd>
                </div>
              ))}
            </dl>`;
  return `<section className="space-y-12 border-t border-border pt-14 sm:pt-16">
        ${sharedWhyHeader}
        <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div className="space-y-8">
            ${foundation}
            ${capabilityRows}
          </div>
          ${designPreviewFragment()}
        </div>
      </section>`;
}

export function marketingQuickStartFragment(_router: RouterType): string {
  return `<section id="quick-start" className="scroll-mt-24 space-y-7">
        <div className="max-w-2xl space-y-4">
          <span aria-hidden className="block h-px w-10 bg-primary" />
          <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{t("single.quickStartTitle")}</h2>
          <p className="max-w-[58ch] text-base leading-7 text-muted-foreground">{t("single.quickStartDescriptionNext")}</p>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-code shadow-surface">
          <div className="flex items-center gap-2.5 border-b border-border/70 px-4 py-3 sm:px-5">
            <span aria-hidden className="size-1.5 rounded-full bg-primary" />
            <span className="truncate font-mono text-[0.7rem] leading-5 text-muted-foreground" dir="ltr">__PROJECT_NAME__</span>
          </div>
          <ol className="divide-y divide-border/50 px-4 font-mono text-sm leading-6 text-code-foreground sm:px-5" dir="ltr">
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-xs text-muted-foreground">$</span><code className="min-w-0 break-all">cd __PROJECT_NAME__</code></li>
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-xs text-muted-foreground">$</span><code className="min-w-0 break-all">bun run install:bootstrap</code></li>
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-xs text-muted-foreground">$</span><code className="min-w-0">bun run dev</code></li>
          </ol>
        </div>
        <p className="max-w-[65ch] text-sm leading-6 text-muted-foreground">{t("single.quickStartServices")}</p>
      </section>`;
}

export function marketingFooterFragment(
  router: RouterType,
  hasBilling = true,
  options: MarketingOptions = { ...noMarketingCapabilities, hasAuth: true },
): string {
  const linkProp = router === "next" ? "href" : "to";
  const linkStyle =
    "text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline";
  const signIn = options.hasAuth
    ? `<Link ${linkProp}="/auth/sign-in" className="${linkStyle}">{t("footer.signIn")}</Link>`
    : "";
  const billing = hasBilling
    ? `<Link ${linkProp}="/billing" className="${linkStyle}">{t("footer.billing")}</Link>`
    : "";
  const navigation =
    signIn || billing
      ? `<nav aria-label={t("preview.footerNavigation")} className="flex flex-wrap items-center gap-x-6 gap-y-3">${signIn}${billing}</nav>`
      : "";
  return `<footer className="flex flex-col gap-6 border-t border-border py-10 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <BrandWordmark />
          <p className="max-w-[40ch] text-sm leading-6 text-muted-foreground">{t("footer.tagline")}</p>
        </div>
        ${navigation}
      </footer>`;
}
