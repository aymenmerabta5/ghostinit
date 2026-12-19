import type { FrameworkName, ProjectMode } from "../../../lib/addons.js";
import { file, type TemplateFile } from "../../shared.js";

/** A provider redirect is navigation only; the authenticated snapshot owns payment state. */
export function billingReturnPageFiles(
  mode: ProjectMode,
  framework: FrameworkName,
): TemplateFile[] {
  const root = mode === "monorepo" ? "apps/web/" : "";
  const files: TemplateFile[] = [
    file(
      `${root}src/features/billing/components/return-page.tsx`,
      `"use client";
import type * as React from "react";
import ${framework === "nextjs" ? 'Link from "next/link"' : '{ Link } from "@tanstack/react-router"'};
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";

export function BillingReturnView({ outcome }: { outcome: "success" | "cancel" }): React.JSX.Element {
  const t = useSurfaceTranslations("billing");
  const success = outcome === "success";
  return (
    <main className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-xl items-start px-5 py-10 sm:px-8 sm:py-14">
      <Card className="w-full">
        <CardHeader className="gap-2">
          <div aria-hidden className="ui-spectral h-px w-12" />
          <CardTitle as="h1" className="text-[1.75rem] leading-tight tracking-[-0.035em] sm:text-[2rem]">{t(success ? "checkoutReturnTitle" : "checkoutCancelledTitle")}</CardTitle>
          <CardDescription className="max-w-[52ch] text-sm leading-6">{t(success ? "checkoutReturnDescription" : "checkoutCancelledDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div aria-hidden className="ui-rule" />
          <Button render={<Link ${framework === "nextjs" ? "href" : "to"}="/billing" />} nativeButton={false} className="self-start">{t("backToBilling")}</Button>
        </CardContent>
      </Card>
    </main>
  );
}
`,
    ),
    file(
      `${root}src/features/billing/return-page.tsx`,
      `import type * as React from "react";\nimport { BillingReturnView } from "./components/return-page";\nexport function BillingReturnPage({ outcome }: { outcome: "success" | "cancel" }): React.JSX.Element { return <BillingReturnView outcome={outcome} />; }\n`,
    ),
  ];
  for (const outcome of ["success", "cancel"] as const) {
    if (framework === "nextjs") {
      files.push(
        file(
          `${root}src/app/billing/${outcome}/page.tsx`,
          `import { BillingReturnPage } from "@/features/billing/return-page";
export default function Page() { return <BillingReturnPage outcome="${outcome}" />; }
`,
        ),
      );
    } else {
      // Trailing underscore excludes the /billing page's component tree.
      files.push(
        file(
          `${root}src/routes/billing_.${outcome}.tsx`,
          `import { createFileRoute } from "@tanstack/react-router";
import { BillingReturnPage } from "@/features/billing/return-page";
export const Route = createFileRoute("/billing_/${outcome}")({ component: Page });
function Page() { return <BillingReturnPage outcome="${outcome}" />; }
`,
        ),
      );
    }
  }
  return files;
}
