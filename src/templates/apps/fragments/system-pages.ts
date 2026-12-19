import { file, type TemplateFile } from "../../shared.js";
import type { RouterType } from "./system/shared.js";
import {
  notFoundViewContent,
  unauthorizedViewContent,
  forbiddenViewContent,
  singleNotFoundViewContent,
} from "./system/access-pages.js";
import {
  errorViewContent,
  globalErrorViewContent,
  loadingViewContent,
} from "./system/recovery-pages.js";
import {
  adminRouteSkeletonsContent,
  routeSkeletonFrameContent,
  routeSkeletonsContent,
  workspaceRouteSkeletonsContent,
} from "./system/route-skeletons.js";

function routeContent(router: RouterType, name: string, route: string): string {
  if (router === "next")
    return `export { ${name} as default } from "@/features/system/${route}";\n`;
  const routePath = route === "not-found" ? "/$notFound" : `/${route}`;
  return `import { createFileRoute } from "@tanstack/react-router";
import { ${name} } from "@/features/system/${route}";
export const Route = createFileRoute("${routePath}")({ component: ${name} });
`;
}
export function notFoundFileContent(router: RouterType): string {
  return routeContent(router, "NotFoundScreen", "not-found");
}
export function unauthorizedFileContent(router: RouterType): string {
  return routeContent(router, "UnauthorizedScreen", "unauthorized");
}
export function forbiddenFileContent(router: RouterType): string {
  return routeContent(router, "ForbiddenScreen", "forbidden");
}
export function errorFileContent(_router: RouterType): string {
  return `"use client";
export { UnexpectedErrorScreen as default } from "@/features/system/unexpected-error";
`;
}
export function globalErrorFileContent(): string {
  return `"use client";
import "./globals.css";
export { GlobalErrorScreen as default } from "@/features/system/global-error";
`;
}
export function loadingFileContent(): string {
  return 'export { LoadingScreen as default } from "@/features/system/loading";\n';
}

function asScreen(source: string, name: string): string {
  return source
    .replace(/export const Route = createFileRoute\([^]*?\}\)\s*;?/, "")
    .replace("createFileRoute, Link", "Link")
    .replace(
      /(?:export default )?function (?:NotFoundPage|NotFound|UnauthorizedPage|Unauthorized|ForbiddenPage|Forbidden|GlobalError|Error|Loading)\(/,
      `export function ${name}(`,
    );
}

export function systemFeatureFiles(
  router: RouterType,
  sourceRoot: string,
  hasAuth: boolean,
  single = false,
): TemplateFile[] {
  const root = `${sourceRoot}/features/system`;
  return [
    file(
      `${root}/use-report-error.ts`,
      `"use client";
import { useEffect } from "react";
export function useReportError(error: unknown): void {
  useEffect(() => { console.error(error); }, [error]);
}
`,
    ),
    file(
      `${root}/not-found.tsx`,
      asScreen(
        single && router === "tanstack" ? singleNotFoundViewContent() : notFoundViewContent(router),
        "NotFoundScreen",
      ),
    ),
    ...(hasAuth && !single
      ? [
          file(
            `${root}/unauthorized.tsx`,
            asScreen(unauthorizedViewContent(router), "UnauthorizedScreen"),
          ),
          file(`${root}/forbidden.tsx`, asScreen(forbiddenViewContent(router), "ForbiddenScreen")),
        ]
      : []),
    ...(router === "next"
      ? [
          file(
            `${root}/unexpected-error.tsx`,
            asScreen(errorViewContent(router), "UnexpectedErrorScreen"),
          ),
          file(`${root}/global-error.tsx`, asScreen(globalErrorViewContent(), "GlobalErrorScreen")),
          file(`${root}/loading.tsx`, asScreen(loadingViewContent(), "LoadingScreen")),
          ...(hasAuth
            ? [
                file(`${root}/route-skeleton-frame.tsx`, routeSkeletonFrameContent()),
                file(`${root}/route-skeletons.tsx`, routeSkeletonsContent()),
                file(`${root}/workspace-route-skeletons.tsx`, workspaceRouteSkeletonsContent()),
                file(`${root}/admin-route-skeletons.tsx`, adminRouteSkeletonsContent()),
              ]
            : []),
        ]
      : [file(`${root}/route-fallbacks.tsx`, routeFallbacksContent(single))]),
  ];
}

function routeFallbacksContent(_single: boolean): string {
  return `import type * as React from "react";
import { Button } from "@/components/ui/button";
import { useStandaloneSurfaceTranslations } from "@/lib/translations.standalone";
import { useReportError } from "./use-report-error";

export function RouteErrorScreen({ error, retry }: { error: unknown; retry: () => void }): React.JSX.Element {
  const t = useStandaloneSurfaceTranslations("errors");
  useReportError(error);
  return <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-10 sm:px-8"><div className="ui-frame w-full max-w-[440px] px-1 py-2 sm:px-2">
    <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("unexpected.title")}</h1>
    <p className="mt-3 max-w-[44ch] text-base leading-7 text-muted-foreground">{t("unexpected.description")}</p>
    <div className="mt-8"><Button type="button" onClick={retry}>{t("unexpected.retry")}</Button></div>
  </div></main>;
}

export function RouteNotFoundScreen(): React.JSX.Element {
  const t = useStandaloneSurfaceTranslations("errors");
  return <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-10 sm:px-8"><div className="ui-frame w-full max-w-[440px] px-1 py-2 sm:px-2">
    <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("notFound.title")}</h1>
    <p className="mt-3 max-w-[44ch] text-base leading-7 text-muted-foreground">{t("notFound.shortDescription")}</p>
  </div></main>;
}
`;
}
