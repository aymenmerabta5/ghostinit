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

export const sharedWhyHeader = `<div className="max-w-2xl">
          <h2 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("features.title")}</h2>
          <p className="mt-3 max-w-[56ch] text-base leading-7 text-muted-foreground">{t("features.description")}</p>
        </div>`;

export const sharedFoundation = `<article className="max-w-[58ch] border-t border-border/70 pt-5">
          <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("features.architectureTitle")}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("features.architectureDescription")}</p>
        </article>`;
