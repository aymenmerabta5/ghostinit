/** Marketing route orchestrator. Section implementations are emitted as focused components. */
import type { RouterType } from "./shared.js";

export function buildMarketingPageContent(router: RouterType): string {
  const imports = `import { MarketingFeatures } from "@/components/marketing/features";
import { MarketingFooter } from "@/components/marketing/footer";
import { MarketingHero } from "@/components/marketing/hero";
import { MarketingQuickStart } from "@/components/marketing/quick-start";`;
  const sections = `        <MarketingHero />
        <MarketingFeatures />
        <MarketingQuickStart />
        <MarketingFooter />`;

  if (router === "tanstack") {
    return `import type * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
${imports}

export const Route = createFileRoute("/")({ component: HomePage });

function HomePage(): React.JSX.Element {
  return (
    <main className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 py-8 sm:gap-14 sm:px-8 lg:px-10 lg:py-10">
${sections}
      </div>
    </main>
  );
}
`;
  }

  return `import type * as React from "react";
import { Suspense } from "react";
${imports}

function MarketingSectionFallback(): React.JSX.Element {
  return <div className="h-40 w-full rounded-lg border border-border/60 bg-muted/30 motion-safe:animate-pulse" aria-hidden="true" />;
}

export default function HomePage(): React.JSX.Element {
  return (
    <main className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 py-8 sm:gap-14 sm:px-8 lg:px-10 lg:py-10">
        <Suspense fallback={<MarketingSectionFallback />}><MarketingHero /></Suspense>
        <Suspense fallback={<MarketingSectionFallback />}><MarketingFeatures /></Suspense>
        <Suspense fallback={<MarketingSectionFallback />}><MarketingQuickStart /></Suspense>
        <Suspense fallback={<MarketingSectionFallback />}><MarketingFooter /></Suspense>
      </div>
    </main>
  );
}
`;
}
