import { desktopShellDataFiles } from "./data.js";
import { file, type TemplateFile } from "../../../shared.js";
import { fullDesktopCapabilities, type DesktopCapabilities, type DesktopMode } from "../model.js";
import { desktopAppShellContent } from "./app-shell.js";
import { desktopNavigationContent } from "./navigation.js";
import { desktopUpdateActionContent, desktopWindowControlsContent } from "./window-chrome.js";

function protectedPaths(capabilities: DesktopCapabilities): string[] {
  return [
    ...(capabilities.hasAuth ? ["/dashboard", "/settings"] : []),
    ...(capabilities.hasAuth && capabilities.hasApi ? ["/workspace"] : []),
    ...(
      [
        [capabilities.hasMessaging, "/messages"],
        [capabilities.hasNotifications, "/notifications"],
        [capabilities.hasJobs, "/jobs"],
        [capabilities.hasBilling, "/billing"],
        [capabilities.hasHarness, "/agent"],
      ] as const
    )
      .filter(([enabled]) => enabled)
      .map(([, path]) => path),
    ...(capabilities.hasAdmin ? ["/admin", "/admin/users", "/admin/users/create"] : []),
  ];
}

export function desktopRouteRootContent(
  capabilities: DesktopCapabilities = fullDesktopCapabilities,
  mode: DesktopMode = "monorepo",
): string {
  const alias = mode === "single" ? "@/renderer" : "@";
  return `import { createRootRoute${capabilities.hasAuth ? ", redirect" : ""} } from "@tanstack/react-router";
import { DesktopAppShell } from "${alias}/features/app-shell/app-shell";
${
  capabilities.hasAuth
    ? `import { readDesktopSession } from "${alias}/features/app-shell/queries";
const authenticatedDesktopRoutes = new Set(${JSON.stringify(protectedPaths(capabilities))});
async function requireAuthenticatedDesktopRoute(pathname: string): Promise<void> {
  if (!authenticatedDesktopRoutes.has(pathname)) return;
  const result = await readDesktopSession();
  if (!result.data?.user) throw redirect({ to: "/auth/sign-in" });
}`
    : ""
}
export const Route = createRootRoute({ ${capabilities.hasAuth ? "beforeLoad: ({ location }) => requireAuthenticatedDesktopRoute(location.pathname), " : ""}component: DesktopAppShell });
`;
}

export function desktopShellFeatureFiles(
  capabilities: DesktopCapabilities,
  mode: DesktopMode,
): TemplateFile[] {
  const root = `${mode === "single" ? "src" : "apps/desktop/src"}/renderer/features/app-shell`;
  return [
    file(`${root}/app-shell.tsx`, desktopAppShellContent(capabilities, mode)),
    file(`${root}/window-controls.tsx`, desktopWindowControlsContent(capabilities.hasI18n, mode)),
    file(`${root}/update-action.tsx`, desktopUpdateActionContent(capabilities.hasI18n, mode)),
    file(`${root}/components/navigation.tsx`, desktopNavigationContent(capabilities, mode)),
    ...desktopShellDataFiles(root, capabilities, mode),
  ];
}
