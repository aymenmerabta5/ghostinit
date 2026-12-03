import { file, type TemplateFile } from "../../../shared.js";

export interface RouteLoadingOptions {
  readonly auth: boolean;
  readonly email: boolean;
  readonly billing: boolean;
  readonly admin: boolean;
  readonly agent: boolean;
}

const SKELETON_MODULES: Readonly<Record<string, string>> = {
  AuthRouteSkeleton: "route-skeletons",
  ProfileRouteSkeleton: "route-skeletons",
  TwoFactorRouteSkeleton: "route-skeletons",
  SettingsRouteSkeleton: "workspace-route-skeletons",
  BillingRouteSkeleton: "workspace-route-skeletons",
  AdminRouteSkeleton: "workspace-route-skeletons",
  AgentRouteSkeleton: "workspace-route-skeletons",
};

function loadingExport(name: string): string {
  const module = SKELETON_MODULES[name];
  if (!module) throw new Error(`Unknown route skeleton: ${name}`);
  return `export { ${name} as default } from "@/features/system/${module}";\n`;
}

/**
 * Route-shaped `loading.tsx` files so a navigation into a workspace route shows
 * its own skeleton instead of the generic application loader.
 */
export function nextRouteLoadingFiles(
  sourceRoot: string,
  options: RouteLoadingOptions,
): TemplateFile[] {
  const files: TemplateFile[] = [];
  const add = (segment: string, name: string): void => {
    files.push(file(`${sourceRoot}/app/${segment}/loading.tsx`, loadingExport(name)));
  };
  if (options.auth) {
    add("auth", "AuthRouteSkeleton");
    add("profile", "ProfileRouteSkeleton");
    add("settings", "SettingsRouteSkeleton");
    if (options.email) add("2fa", "TwoFactorRouteSkeleton");
  }
  if (options.billing) add("billing", "BillingRouteSkeleton");
  if (options.admin) add("admin", "AdminRouteSkeleton");
  if (options.agent) add("agent", "AgentRouteSkeleton");
  return files;
}
