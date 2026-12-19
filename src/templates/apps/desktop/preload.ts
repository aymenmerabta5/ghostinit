import {
  desktopHarnessPreloadBridge,
  desktopHarnessPreloadType,
} from "../fragments/harness/index.js";

export function desktopPreloadContent(
  hasAuth = true,
  hasI18n = false,
  hasHarness = false,
  hasRemoteTransport = hasAuth,
  hasConvex = false,
  hasConvexStorage = false,
): string {
  const authTypes = hasAuth
    ? `  authStartOAuth: (input: { authorizationURL: string; callbackURL: string }) => Promise<{ completed: true }>;
`
    : "";
  const authBridge = hasAuth
    ? `  authStartOAuth: (input) => ipcRenderer.invoke("desktop:auth-start-oauth", input),
`
    : "";
  const i18nType = hasI18n ? "  getSystemLocale: () => Promise<string>;\n" : "";
  const i18nBridge = hasI18n
    ? '  getSystemLocale: () => ipcRenderer.invoke("desktop:get-system-locale"),\n'
    : "";
  const harnessType = hasHarness ? desktopHarnessPreloadType() : "";
  const harnessBridge = hasHarness ? desktopHarnessPreloadBridge() : "";
  const apiType = hasRemoteTransport
    ? `  apiFetch: (input: { body: Uint8Array | null; headers: [string, string][]; method: string; url: string }) => Promise<{ body: Uint8Array; headers: [string, string][]; status: number; statusText: string }>;
`
    : "";
  const apiBridge = hasRemoteTransport
    ? `  apiFetch: (input) => ipcRenderer.invoke("desktop:api-fetch", input),
`
    : "";
  return `import { contextBridge, ipcRenderer } from "electron";

const DESKTOP_API_URL_ARGUMENT = "--ghostinit-desktop-api-url=";

function desktopOriginArgument(prefix: string, label: string, allowHttp: boolean): string {
  let encoded: string | undefined;
  for (const argument of process.argv) {
    if (argument.startsWith(prefix)) {
      encoded = argument.slice(prefix.length);
    }
  }
  if (!encoded) throw new Error(\`The \${label} was not provided by the main process\`);
  let value: string;
  try {
    value = decodeURIComponent(encoded);
  } catch {
    throw new Error(\`The \${label} provided by the main process is invalid\`);
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(\`The \${label} provided by the main process is invalid\`);
  }
  const protocolAllowed = allowHttp
    ? parsed.protocol === "https:" || parsed.protocol === "http:"
    : parsed.protocol === "https:";
  if (!protocolAllowed || value !== parsed.origin) {
    throw new Error(\`The \${label} provided by the main process is invalid\`);
  }
  return parsed.origin;
}

function desktopApiUrl(): string {
  return desktopOriginArgument(DESKTOP_API_URL_ARGUMENT, "desktop API URL", true);
}
${
  hasConvex
    ? `
function desktopConvexUrl(): string {
  return desktopOriginArgument("--ghostinit-desktop-convex-url=", "desktop Convex URL", false);
}
`
    : ""
}

// Adapted from t3code apps/desktop/src/preload.ts; exposes typed desktopBridge via contextBridge
// t3code uses exposeClerkBridge + 80 channels; we expose minimal 8 for starter

export type DesktopClientSettings = {
  theme?: "light" | "dark";
${hasI18n ? '  locale?: "en" | "fr" | "ar";\n' : ""}  [key: string]: unknown;
};

export type DesktopUpdateCheck = {
  isUpdateAvailable: boolean;
  updateInfo: {
    version: string;
    releaseName: string | null;
    releaseDate: string;
    releaseNotes: string | null;
  } | null;
};

export type DesktopBridge = {
  readonly apiUrl: string;
${hasConvex ? "  readonly convexUrl: string;\n" : ""}${hasConvexStorage ? "  convexStorageFetch: (url: string) => Promise<{\n    body: Uint8Array;\n    headers: [string, string][];\n    status: number;\n    statusText: string\n  }>;\n" : ""}
  getAppBranding: () => Promise<{ name: string; version: string }>;
  getClientSettings: () => Promise<DesktopClientSettings | undefined>;
  setClientSettings: (v: DesktopClientSettings) => Promise<void>;
${authTypes}${i18nType}${harnessType}${apiType}  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  updatesCheck: () => Promise<DesktopUpdateCheck>;
  updatesDownload: () => Promise<{ downloaded: true }>;
  updatesInstall: () => Promise<void>;
  shellOpenExternal: (url: string) => Promise<void>;
};

const bridge: DesktopBridge = {
  apiUrl: desktopApiUrl(),
${hasConvex ? "  convexUrl: desktopConvexUrl(),\n" : ""}${hasConvexStorage ? '  convexStorageFetch: (url) => ipcRenderer.invoke("desktop:convex-storage-fetch", url),\n' : ""}
  getAppBranding: () => ipcRenderer.invoke("desktop:get-app-branding"),
  getClientSettings: () => ipcRenderer.invoke("desktop:get-client-settings"),
  setClientSettings: (v) => ipcRenderer.invoke("desktop:set-client-settings", v),
${authBridge}${i18nBridge}${harnessBridge}${apiBridge}  windowMinimize: () => ipcRenderer.invoke("desktop:window-minimize"),
  windowMaximize: () => ipcRenderer.invoke("desktop:window-maximize"),
  windowClose: () => ipcRenderer.invoke("desktop:window-close"),
  updatesCheck: () => ipcRenderer.invoke("desktop:updates-check"),
  updatesDownload: () => ipcRenderer.invoke("desktop:updates-download"),
  updatesInstall: () => ipcRenderer.invoke("desktop:updates-install"),
  shellOpenExternal: (url) => ipcRenderer.invoke("desktop:shell-open-external", url),
};

contextBridge.exposeInMainWorld("desktopBridge", bridge);

declare global {
  interface Window {
    desktopBridge: DesktopBridge;
  }
}
`;
}
