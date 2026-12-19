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
  return `<section className="grid items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
        <div className="ui-stagger flex min-w-0 flex-col items-start gap-6">
          <h1 className="font-display text-[clamp(2.75rem,6vw,4.75rem)] font-semibold leading-[0.98] tracking-[-0.045em]">
            <span className="block">{t("hero.title")}</span>
            <span className="block text-primary">{t("hero.titleAccent")}</span>
          </h1>
          <p className="max-w-[48ch] text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">{t("${description}")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" render={${primary}} nativeButton={false}>{t("${options.hasAuth ? "hero.primaryCta" : "single.quickStartTitle"}")}<ArrowRight className="rtl:rotate-180" data-icon="inline-end" aria-hidden /></Button>
            ${secondary}
          </div>
        </div>
        <div className="min-w-0">
          ${projectPreviewFragment(router, options, layout)}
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
      ? `<article className="max-w-[58ch] border-t border-border/70 pt-5">
              <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("single.flatTitle")}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("single.flatDescription${framework}")}</p>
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
      : `<dl className="divide-y divide-border/70 border-y border-border/70">
              {[
${capabilities.map(({ title, description }) => `{ title: t("${title}"), description: t("${description}") },`).join("\n")}
              ].map(({ title, description }) => (
                <div key={title} className="grid gap-1.5 py-4 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-8">
                  <dt className="text-sm font-medium leading-6 text-foreground">{title}</dt>
                  <dd className="max-w-[52ch] text-sm leading-6 text-muted-foreground">{description}</dd>
                </div>
              ))}
            </dl>`;
  const bodyGrid =
    capabilities.length === 0
      ? `<div className="max-w-xl">${designPreviewFragment()}</div>`
      : `<div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14">
            ${capabilityRows}
            ${designPreviewFragment()}
          </div>`;
  return `<section className="space-y-9">
        <div aria-hidden className="ui-rule" />
        ${sharedWhyHeader}
        <div className="space-y-8">
          ${foundation}
          ${bodyGrid}
        </div>
      </section>`;
}

export function marketingQuickStartFragment(_router: RouterType): string {
  return `<section id="quick-start" className="scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("single.quickStartTitle")}</h2>
          <p className="max-w-[48ch] text-sm leading-6 text-muted-foreground">{t("single.quickStartDescriptionNext")}</p>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-code">
          <div className="flex items-center gap-3 border-b border-border/60 px-4 py-2.5 sm:px-5">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
            <span className="truncate font-mono text-[0.6875rem] leading-5 text-muted-foreground" dir="ltr">__PROJECT_NAME__</span>
          </div>
          <ol className="divide-y divide-border/50 px-4 font-mono text-sm leading-6 text-code-foreground sm:px-5" dir="ltr">
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-[0.6875rem] tabular-nums text-muted-foreground">01</span><code className="min-w-0 break-all">cd __PROJECT_NAME__</code></li>
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-[0.6875rem] tabular-nums text-muted-foreground">02</span><code className="min-w-0 break-all">bun run install:bootstrap</code></li>
            <li className="flex items-baseline gap-3 py-3"><span aria-hidden className="select-none text-[0.6875rem] tabular-nums text-muted-foreground">03</span><code className="min-w-0">bun run dev</code></li>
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
  return `<footer className="flex flex-col gap-6 border-t border-border py-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <BrandWordmark />
          <p className="max-w-[40ch] text-sm leading-6 text-muted-foreground">{t("footer.tagline")}</p>
        </div>
        ${navigation}
      </footer>`;
}
