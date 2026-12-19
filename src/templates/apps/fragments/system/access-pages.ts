import { sharedNotFoundInner, type RouterType } from "./shared.js";

interface AccessPageCopy {
  readonly title: string;
  readonly description: string;
  readonly action: string;
}

/**
 * Shared focused frame for the authorization pages. The same markup is emitted
 * for Next.js and TanStack Start; only the Link target attribute differs.
 */
function accessPagePanel(copy: AccessPageCopy, target: string): string {
  return `<div className="${sharedNotFoundInner.panelClass}">
        <h1 className="${sharedNotFoundInner.titleClass}">{t("${copy.title}")}</h1>
        <p className="${sharedNotFoundInner.descriptionClass}">{t("${copy.description}")}</p>
        <div className="${sharedNotFoundInner.actionsClass}">
          <Button render={<Link ${target} />} nativeButton={false} aria-label={t("${copy.action}")}>{t("${copy.action}")}</Button>
        </div>
      </div>`;
}

export function notFoundViewContent(router: RouterType): string {
  const copy: AccessPageCopy = {
    title: "notFound.title",
    description: "notFound.description",
    action: "notFound.backHome",
  };
  if (router === "tanstack") {
    return `import * as React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";

export const Route = createFileRoute('/$notFound')({
  component: NotFoundPage,
})

function NotFoundPage(): React.JSX.Element {
  const t = useSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'to="/"')}
    </main>
  )
}
`;
  }
  return `import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getSurfaceTranslations } from "@/lib/translations.server";

async function NotFoundContent(): Promise<React.JSX.Element> {
  const t = await getSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'href="/"')}
    </main>
  );
}

export default function NotFound(): React.JSX.Element {
  return <Suspense fallback={<main className="${sharedNotFoundInner.mainClass}" aria-busy="true" />}><NotFoundContent /></Suspense>;
}
`;
}

export function unauthorizedViewContent(router: RouterType): string {
  const copy: AccessPageCopy = {
    title: "unauthorized.title",
    description: "unauthorized.description",
    action: "unauthorized.signIn",
  };
  if (router === "tanstack") {
    return `import * as React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";

export const Route = createFileRoute('/unauthorized')({
  component: UnauthorizedPage,
})

function UnauthorizedPage(): React.JSX.Element {
  const t = useSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'to="/auth/sign-in"')}
    </main>
  )
}
`;
  }
  return `import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getSurfaceTranslations } from "@/lib/translations.server";

async function UnauthorizedContent(): Promise<React.JSX.Element> {
  const t = await getSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'href="/auth/sign-in"')}
    </main>
  );
}

export default function Unauthorized(): React.JSX.Element {
  return <Suspense fallback={<main className="${sharedNotFoundInner.mainClass}" aria-busy="true" />}><UnauthorizedContent /></Suspense>;
}
`;
}

export function forbiddenViewContent(router: RouterType): string {
  const copy: AccessPageCopy = {
    title: "forbidden.title",
    description: "forbidden.description",
    action: "forbidden.backHome",
  };
  if (router === "tanstack") {
    return `import * as React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";

export const Route = createFileRoute('/forbidden')({
  component: ForbiddenPage,
})

function ForbiddenPage(): React.JSX.Element {
  const t = useSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'to="/"')}
    </main>
  )
}
`;
  }
  return `import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getSurfaceTranslations } from "@/lib/translations.server";

async function ForbiddenContent(): Promise<React.JSX.Element> {
  const t = await getSurfaceTranslations("errors");
  return (
    <main className="${sharedNotFoundInner.mainClass}">
      ${accessPagePanel(copy, 'href="/"')}
    </main>
  );
}

export default function Forbidden(): React.JSX.Element {
  return <Suspense fallback={<main className="${sharedNotFoundInner.mainClass}" aria-busy="true" />}><ForbiddenContent /></Suspense>;
}
`;
}

/** Frontend-only single projects have no authorization fallback routes. */
export function singleNotFoundViewContent(): string {
  return [
    "import * as React from 'react'",
    "import { createFileRoute, Link } from '@tanstack/react-router'",
    "import { Button } from '@/components/ui/button'",
    "import { useSurfaceTranslations } from '@/lib/translations'",
    "",
    "export const Route = createFileRoute('/$notFound')({ component: NotFoundPage })",
    "function NotFoundPage(): React.JSX.Element {",
    "  const t = useSurfaceTranslations('errors')",
    "  return (",
    `    <main className='${sharedNotFoundInner.mainClass}'>`,
    `      ${accessPagePanel(
      {
        title: "notFound.title",
        description: "notFound.description",
        action: "notFound.backHome",
      },
      "to='/'",
    )}`,
    "    </main>",
    "  )",
    "}",
    "",
  ].join("\n");
}
