import { file, type TemplateFile } from "../../../shared.js";
import { fullDesktopCapabilities, type DesktopCapabilities, type DesktopMode } from "../model.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";

function desktopHomeScreenContent(
  capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(
    capabilities.hasI18n,
    "desktopHome",
    nativeI18nImportPath("desktop", mode),
  );
  const routerImport = capabilities.hasAuth ? `import { Link } from "@tanstack/react-router";` : "";
  const actionImports = capabilities.hasAuth
    ? 'import { Button } from "@/components/ui/button";'
    : 'import { Badge } from "@/components/ui/badge";';
  const skeletonImport =
    capabilities.hasAuth || capabilities.hasApi
      ? 'import { Skeleton } from "@/components/ui/skeleton";'
      : "";
  const primaryAction = capabilities.hasAuth
    ? `<Button render={<Link to="/dashboard" />} nativeButton={false}>${i18n.child("openDashboard", "Open dashboard")}</Button>`
    : `<Badge variant="secondary">${i18n.child("frontendOnlyWorkspace", "Frontend-only workspace")}</Badge>`;
  const authStatus = capabilities.hasI18n
    ? 'isAuthenticated ? user?.email : t("notSignedIn")'
    : 'isAuthenticated ? user?.email : "Not signed in"';
  const authRow = capabilities.hasAuth
    ? `<div className="grid gap-1 px-5 py-4 sm:grid-cols-[8rem_1fr] sm:items-center">
              <dt className="text-xs font-medium text-muted-foreground">${i18n.child("identity", "Identity")}</dt>
              <dd className="min-w-0 text-sm">{isPending ? <Skeleton className="h-4 w-48" aria-label={${i18n.value("checkingSession", "Checking session…")}} /> : <span className="break-all">{${authStatus}}</span>}</dd>
            </div>`
    : "";
  const healthStatus = capabilities.hasI18n
    ? 'health.data ? t("apiStatusAt", { status: health.data.status, time: health.data.time }) : t("unavailable")'
    : 'health.data ? `${health.data.status} at ${health.data.time}` : health.error instanceof Error ? health.error.message : "Unavailable"';
  const apiRow = capabilities.hasApi
    ? `<div className="grid gap-1 px-5 py-4 sm:grid-cols-[8rem_1fr] sm:items-center">
              <dt className="text-xs font-medium text-muted-foreground">${i18n.child("apiHealth", "API health")}</dt>
              <dd className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground">
                {health.isPending ? <Skeleton className="h-4 w-48" aria-label={${i18n.value("checking", "Checking…")}} /> : <>
                  <span aria-hidden="true" className={"size-1.5 shrink-0 rounded-full " + (health.data ? "bg-success" : "bg-destructive")} />
                  <span className="min-w-0 break-words">{${healthStatus}}</span>
                </>}
              </dd>
            </div>`
    : "";
  const architectureItems = [
    `<li className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" /><span>${i18n.child("architecturePreload", "Electron isolates privileged APIs behind the typed preload bridge.")}</span></li>`,
    capabilities.hasApi
      ? `<li className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" /><span>${i18n.child("architectureApi", "Remote state uses typed oRPC query options and one shared QueryClient policy.")}</span></li>`
      : "",
    capabilities.hasAuth
      ? `<li className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" /><span>${i18n.child("architectureAuth", "Better Auth owns identity flows; the renderer sends credentials with every request.")}</span></li>`
      : "",
    `<li className="flex gap-2.5"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" /><span>${i18n.child("architectureTheme", "The dark-first semantic theme is shared with the generated web UI.")}</span></li>`,
  ].join("");

  return `${routerImport}
${capabilities.hasAuth || capabilities.hasApi ? 'import { useDesktopHome } from "./queries";' : ""}
${actionImports}
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
${skeletonImport}
${i18n.importLine}

export function HomeScreen() {
${i18n.hookLine}
${capabilities.hasAuth || capabilities.hasApi ? `  const { ${[capabilities.hasAuth ? "user, isAuthenticated, isPending" : "", capabilities.hasApi ? "health" : ""].filter(Boolean).join(", ")} } = useDesktopHome();` : ""}

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-8 lg:py-10">
      <section className="ui-halo flex flex-col gap-4">
        <p className="font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground">${i18n.child("kicker", "GhostInit desktop")}</p>
        <h1 className="max-w-[24ch] font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] text-balance sm:text-[2rem]">${i18n.child("title", "A focused client for your generated application.")}</h1>
        <p className="max-w-[60ch] text-base leading-7 text-muted-foreground">${i18n.child("description", "Electron, TanStack Router, semantic Tailwind tokens, and a constrained preload bridge. Every enabled capability is explicit in the generated source.")}</p>
        <div>${primaryAction}</div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="ui-frame">
          <CardHeader className="border-b">
            <CardTitle as="h2" id="runtime-status">${i18n.child("runtimeStatus", "Runtime status")}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <dl className="divide-y divide-border">
              ${authRow}
              ${apiRow}
              <div className="grid gap-1 px-5 py-4 sm:grid-cols-[8rem_1fr] sm:items-center">
                <dt className="text-xs font-medium text-muted-foreground">${i18n.child("desktopBridge", "Desktop bridge")}</dt>
                <dd><code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">window.desktopBridge</code></dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">${i18n.child("architectureTitle", "Architecture")}</h2>
          <ul className="ui-stagger flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">${architectureItems}</ul>
        </section>
      </div>
    </main>
  );
}
`;
}

export function desktopRouteIndexContent(
  _capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  return `import { createFileRoute } from "@tanstack/react-router";
import { HomeScreen } from "${mode === "single" ? "@/renderer" : "@"}/features/home/screen";
export const Route = createFileRoute("/")({ component: HomeScreen });
`;
}
export function desktopHomeFeatureFiles(
  capabilities: DesktopCapabilities,
  mode: DesktopMode,
): TemplateFile[] {
  const root = `${mode === "single" ? "src" : "apps/desktop/src"}/renderer/features/home`;
  return [
    file(`${root}/screen.tsx`, desktopHomeScreenContent(capabilities, mode)),
    ...(capabilities.hasAuth || capabilities.hasApi
      ? [
          file(
            `${root}/queries.ts`,
            `${capabilities.hasAuth ? 'import { useAuth } from "../../hooks/useAuth";' : ""}
${capabilities.hasApi ? 'import { useQuery } from "@tanstack/react-query";\nimport { desktopQueryOptions } from "../../lib/orpc";' : ""}
export function useDesktopHome() {
${capabilities.hasAuth ? "  const identity = useAuth();" : ""}
${capabilities.hasApi ? "  const health = useQuery(desktopQueryOptions.health());" : ""}
  return { ${[capabilities.hasAuth ? "...identity" : "", capabilities.hasApi ? "health" : ""].filter(Boolean).join(", ")} };
}
`,
          ),
        ]
      : []),
  ];
}
