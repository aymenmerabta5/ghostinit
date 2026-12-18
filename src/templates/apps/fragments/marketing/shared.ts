export type RouterType = "next" | "tanstack";
export type MarketingLayout = "single" | "monorepo";

export interface MarketingOptions {
  readonly hasAuth: boolean;
  readonly hasApi: boolean;
  readonly hasBilling: boolean;
  readonly hasHarness: boolean;
  readonly database: "postgres" | "convex" | "none";
}

export const noMarketingCapabilities: MarketingOptions = {
  hasAuth: false,
  hasApi: false,
  hasBilling: false,
  hasHarness: false,
  database: "none",
};

export const sharedWhyHeader = `<div className="max-w-2xl space-y-4">
          <span aria-hidden className="block h-px w-10 bg-primary" />
          <h2 className="text-3xl font-semibold leading-[1.08] tracking-tight sm:text-4xl md:text-[2.75rem]">{t("features.title")}</h2>
          <p className="max-w-[56ch] text-base leading-7 text-muted-foreground">{t("features.description")}</p>
        </div>`;

export const sharedFoundation = `<article className="border-s-2 border-primary/60 ps-5">
          <h3 className="text-xl font-semibold leading-snug tracking-tight">{t("features.architectureTitle")}</h3>
          <p className="mt-2.5 max-w-[48ch] text-sm leading-6 text-muted-foreground">{t("features.architectureDescription")}</p>
        </article>`;
