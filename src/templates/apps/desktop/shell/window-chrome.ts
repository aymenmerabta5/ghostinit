import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";
import type { DesktopMode } from "../model.js";

/** Title-bar window controls and the update affordance, kept in one chrome module. */
export function desktopWindowControlsContent(
  hasI18n = false,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(hasI18n, "header", nativeI18nImportPath("desktop", mode));
  return `import type * as React from "react";
import { Minus, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { minimizeWindow, maximizeWindow, closeWindow } from "./mutations";
${i18n.importLine}

export function WindowControls(): React.JSX.Element {
${i18n.hookLine}
  return (
    <div className="flex items-center gap-0.5" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
      <Button type="button" size="icon" variant="ghost" className="size-8 rounded-md" onClick={minimizeWindow} aria-label={${i18n.value("windowMinimize", "Minimize")}}>
        <Minus aria-hidden />
      </Button>
      <Button type="button" size="icon" variant="ghost" className="size-8 rounded-md" onClick={maximizeWindow} aria-label={${i18n.value("windowMaximize", "Maximize")}}>
        <Square aria-hidden className="size-3.5" />
      </Button>
      <Button type="button" size="icon" variant="ghost" className="size-8 rounded-md hover:bg-destructive hover:text-destructive-foreground" onClick={closeWindow} aria-label={${i18n.value("windowClose", "Close")}}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
`;
}

export function desktopUpdateActionContent(
  hasI18n = false,
  mode: DesktopMode = "monorepo",
): string {
  const i18n = nativeI18nTemplate(hasI18n, "header", nativeI18nImportPath("desktop", mode));
  return `import type * as React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpdateCheck } from "./use-update-check";
${i18n.importLine}

export function UpdateAction(): React.JSX.Element {
${i18n.hookLine}
  const { check, status } = useUpdateCheck();
  return (
    <Button type="button" variant="ghost" size="sm" onClick={check} aria-live="polite" aria-label={status ?? ${i18n.value("updatesCheck", "Check updates")}}>
      <RefreshCw aria-hidden />
      <span className="hidden xl:inline" aria-hidden="true">{status ?? ${i18n.value("updatesCheck", "Check updates")}}</span>
    </Button>
  );
}
`;
}
