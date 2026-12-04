import { describe, expect, it } from "bun:test";
import { parseSync } from "oxc-parser";
import { resolveCreateConfig } from "../../src/commands/create/resolution.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import type { TemplateFile } from "../../src/templates/shared.js";
import { pdfFilesWithApps } from "../../src/templates/pdf/index.js";

type Mode = "monorepo" | "single";
type Framework = "nextjs" | "tanstack-start";
type App = "web" | "mobile" | "desktop";

function resolvePdfProject(mode: Mode, framework: Framework, apps: App[], pdf = true) {
  const singleNative = mode === "single" && apps.length === 1 && apps[0] !== "web";
  return resolveCreateConfig({
    name: "pdf-surface",
    runtime: "bun",
    mode,
    framework,
    database: singleNative ? "none" : "postgres",
    databaseWasExplicit: !singleNative,
    preset: singleNative && !pdf ? "frontend" : "custom",
    apps,
    billing: [],
    features: [],
    cache: "none",
    deploy: "none",
    withAuth: !singleNative,
    withApi: !singleNative,
    withAnalytics: singleNative && !pdf,
    withI18n: singleNative && !pdf,
    withPdf: pdf,
  });
}

function generate(mode: Mode, framework: Framework, apps: App[], pdf = true): TemplateFile[] {
  const result = resolvePdfProject(mode, framework, apps, pdf);
  if (!result.ok) throw new Error(result.message);
  return generateProjectFiles(result.config, { dryRun: true });
}

function contentAt(files: TemplateFile[], path: string): string {
  const entry = files.find((candidate) => candidate.path === path);
  expect(entry, `missing ${path}`).toBeDefined();
  return entry?.content ?? "";
}

const webRoute = (mode: Mode, framework: Framework): string =>
  mode === "monorepo"
    ? framework === "nextjs"
      ? "apps/web/src/app/pdf/page.tsx"
      : "apps/web/src/routes/pdf.tsx"
    : framework === "nextjs"
      ? "src/app/pdf/page.tsx"
      : "src/routes/pdf.tsx";

const webApiRoute = (mode: Mode, framework: Framework): string =>
  mode === "monorepo"
    ? framework === "nextjs"
      ? "apps/web/src/app/api/pdf/route.ts"
      : "apps/web/src/routes/api/pdf.ts"
    : framework === "nextjs"
      ? "src/app/api/pdf/route.ts"
      : "src/routes/api/pdf.ts";

describe("PDF application-surface parity", () => {
  it("keeps every emitted PDF feature module below the existing 150-line limit", () => {
    for (const mode of ["single", "monorepo"] as const) {
      for (const framework of ["nextjs", "tanstack-start"] as const) {
        const surfaces = pdfFilesWithApps(
          mode,
          mode === "monorepo",
          mode === "monorepo",
          framework,
          true,
          true,
        ).filter((file) => /features\/pdf\//.test(file.path));
        expect(surfaces.length).toBeGreaterThan(0);
        for (const surface of surfaces) {
          const formatted = Bun.spawnSync(
            [process.execPath, "x", "--no-install", "oxfmt", "--stdin-filepath", surface.path],
            { stdin: new TextEncoder().encode(surface.content), stdout: "pipe", stderr: "pipe" },
          );
          expect(formatted.exitCode, formatted.stderr.toString()).toBe(0);
          expect(
            formatted.stdout.toString().split(/\r?\n/).length,
            `${mode}/${framework}/${surface.path}`,
          ).toBeLessThanOrEqual(150);
        }
      }
    }
  });

  const supportedCases = [
    { mode: "monorepo", app: "web", apps: ["web"] },
    { mode: "monorepo", app: "mobile", apps: ["web", "mobile"] },
    { mode: "monorepo", app: "desktop", apps: ["web", "desktop"] },
    { mode: "single", app: "web", apps: ["web"] },
  ] as const satisfies readonly {
    mode: Mode;
    app: App;
    apps: readonly App[];
  }[];

  for (const framework of ["nextjs", "tanstack-start"] as const) {
    for (const { mode, app, apps } of supportedCases) {
      it(`${mode}/${framework}/${apps.join("+")} keeps the ${app} PDF adapter without a page surface`, () => {
        const files = generate(mode, framework, [...apps]);
        const prefix = mode === "monorepo" ? `apps/${app}/` : "";
        let featureRoot: string;
        let adapterPath: string;
        let navigation: string;

        if (app === "web") {
          featureRoot = `${prefix}src/features/pdf`;
          adapterPath =
            mode === "monorepo" ? "packages/pdf/src/client/usePdf.ts" : "src/hooks/usePdf.ts";
          navigation = `${contentAt(files, `${prefix}src/components/workspace-navigation.tsx`)}\n${contentAt(files, `${prefix}src/features/app-shell/navigation-model.ts`)}\n${contentAt(files, `${prefix}src/components/header-user-menu.tsx`)}`;
          expect(files.some(({ path }) => path === webRoute(mode, framework))).toBe(false);
          const routePath = webApiRoute(mode, framework);
          const route = contentAt(files, routePath);
          const implementation =
            framework === "tanstack-start"
              ? contentAt(
                  files,
                  mode === "monorepo"
                    ? "apps/web/src/server/http/pdf.server.ts"
                    : "src/server/http/pdf.server.ts",
                )
              : route;

          if (framework === "tanstack-start") {
            expect(route).toContain('import { createServerOnlyFn } from "@tanstack/react-start"');
            expect(route).toMatch(
              /const dispatchPdfRequest = createServerOnlyFn\(async \(request: Request\): Promise<Response> => \{\s*const \{ handlePdfRequest \} = await import\("@\/server\/http\/pdf\.server"\);\s*return await handlePdfRequest\(request\);\s*\}\);/,
            );
            expect(route).toContain(
              "POST: ({ request }: { request: Request }) => dispatchPdfRequest(request)",
            );
            expect(route).not.toContain(
              '(await import("@/server/http/pdf.server")).handlePdfRequest(request)',
            );
            expect(route).not.toContain("normalizePdfData");
            expect(route).not.toContain("admitPdfRender");
            expect(implementation).toContain('import "server-only"');
          }

          expect(implementation).toContain("normalizePdfData(template, record.data)");
          expect(implementation).toContain("admitPdfRender(actorId)");
        } else if (app === "mobile") {
          featureRoot = `${prefix}src/features/pdf`;
          adapterPath =
            mode === "monorepo" ? "apps/mobile/src/hooks/usePdf.ts" : "src/hooks/usePdfMobile.ts";
          navigation = `${contentAt(files, `${prefix}src/features/app-shell/header.tsx`)}\n${contentAt(files, `${prefix}src/components/providers.tsx`)}`;
          expect(
            files.some(
              ({ path }) =>
                path === `${prefix}app/pdf.tsx` ||
                path === `${mode === "monorepo" ? "apps/mobile/" : ""}app/pdf.tsx`,
            ),
          ).toBe(false);
        } else {
          featureRoot = `${prefix}src/renderer/features/pdf`;
          adapterPath = `${prefix}src/lib/pdf.ts`;
          navigation = `${contentAt(files, `${prefix}src/renderer/features/app-shell/app-shell.tsx`)}\n${contentAt(files, `${prefix}src/renderer/features/app-shell/components/navigation.tsx`)}\n${contentAt(files, `${prefix}src/renderer/routeTree.gen.ts`)}`;
          expect(files.some(({ path }) => path === `${prefix}src/renderer/routes/pdf.tsx`)).toBe(
            false,
          );
        }

        expect(navigation, `${mode}/${framework}/${app}`).not.toContain("/pdf");

        const presentation = contentAt(files, `${featureRoot}/components/pdf-workspace-view.tsx`);
        const workflow = contentAt(files, `${featureRoot}/use-pdf-workspace.ts`);
        const adapter = contentAt(files, adapterPath);
        const parsedAdapter = parseSync(adapterPath, adapter);
        expect(parsedAdapter.errors).toEqual([]);
        expect(workflow).toContain("samplePdfData");
        expect(workflow).toContain("invoice");
        expect(workflow).toContain("certificate");
        expect(workflow).toContain("agreement");
        expect(`${presentation}\n${workflow}`).not.toContain("logoUrl:");
        expect(`${presentation}\n${workflow}`).not.toContain("qrCodeDataUrl:");
        expect(adapter).toContain('credentials: "include"');
        expect(adapter).toContain(
          app === "web" ? "current application origin" : "configured API origin",
        );
        expect(adapter).not.toContain("await res.json() as");
        if (app === "desktop") {
          expect(adapter).toContain("desktopBridgeFetch(url");
          expect(adapter).toContain("window.desktopBridge.apiUrl");
          expect(adapter).not.toContain("await fetch(url");
        }
        expect(`${presentation}\n${workflow}\n${adapter}`).not.toMatch(
          /\bas any\b|as unknown as|@ts-(?:ignore|nocheck)/,
        );

        const serverRoutes = files.filter(
          ({ path }) => path.endsWith("app/api/pdf/route.ts") || path.endsWith("routes/api/pdf.ts"),
        );
        expect(serverRoutes).toHaveLength(1);
      });
    }
  }

  it("all monorepo apps share one server route and keep platform adapters separate", () => {
    const files = generate("monorepo", "nextjs", ["web", "mobile", "desktop"]);
    expect(files.filter(({ path }) => path.endsWith("app/api/pdf/route.ts"))).toHaveLength(1);
    const expected = [
      "packages/pdf/src/client/usePdf.ts",
      "apps/mobile/src/hooks/usePdf.ts",
      "apps/desktop/src/lib/pdf.ts",
    ];
    for (const path of expected)
      expect(
        files.some((entry) => entry.path === path),
        path,
      ).toBe(true);
    for (const path of [
      "apps/web/src/app/pdf/page.tsx",
      "apps/mobile/app/pdf.tsx",
      "apps/desktop/src/renderer/routes/pdf.tsx",
    ])
      expect(
        files.some((entry) => entry.path === path),
        path,
      ).toBe(false);
  });

  it("rejects single native PDF selections without a backend host", () => {
    for (const framework of ["nextjs", "tanstack-start"] as const) {
      for (const app of ["mobile", "desktop"] as const) {
        const result = resolvePdfProject("single", framework, [app], true);
        expect(result.ok, `${framework}/${app}`).toBe(false);
        if (result.ok) throw new Error(`single ${app} PDF must remain unreachable`);
        expect(result.reason).toBe("single-native-server-capabilities-unsupported");
        expect(result.unsupportedSelections).toEqual(
          expect.arrayContaining(["auth", "api", "pdf"]),
        );
      }
    }
  });

  it("capability-off output has no PDF routes, adapters, navigation, or package dependency", () => {
    const disabledCases = [
      { mode: "monorepo", apps: ["web", "mobile", "desktop"] },
      { mode: "single", apps: ["web"] },
      { mode: "single", apps: ["mobile"] },
      { mode: "single", apps: ["desktop"] },
    ] as const satisfies readonly { mode: Mode; apps: readonly App[] }[];
    for (const { mode, apps } of disabledCases) {
      const files = generate(mode, "nextjs", [...apps], false);
      const source = files.map(({ content }) => content).join("\n");
      expect(files.some(({ path }) => /(?:^|\/)pdf(?:\/|\.tsx?$)/i.test(path))).toBe(false);
      expect(source).not.toContain('href="/pdf"');
      expect(source).not.toContain('to="/pdf"');
      const rootManifest = JSON.parse(contentAt(files, "package.json")) as {
        dependencies?: Record<string, string>;
      };
      expect(rootManifest.dependencies?.["@react-pdf/renderer"]).toBeUndefined();
      if (mode === "single" && apps[0] !== "web") {
        expect(
          files.some(
            ({ path }) =>
              path === (apps[0] === "mobile" ? "app/index.tsx" : "src/renderer/routes/index.tsx"),
          ),
        ).toBe(true);
      }
    }
  });
});
