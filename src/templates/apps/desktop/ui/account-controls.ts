import { missingUiFiles } from "../../fragments/web-ui/missing.js";
import { file, type TemplateFile } from "../../../shared.js";
import { layoutFiles } from "../../fragments/web-ui/layout.js";
import { fieldFiles } from "../../fragments/web-ui/field.js";
import { feedbackFiles } from "../../fragments/web-ui/feedback.js";

/** Desktop uses the same reviewed DOM primitives as its shared account views. */
export function desktopAccountControlFiles(
  sourceRoot: string,
  translationImport: string,
): TemplateFile[] {
  const primitives = [...layoutFiles(), ...fieldFiles(), ...missingUiFiles(), ...feedbackFiles()];
  const utilitiesImport = sourceRoot.startsWith("apps/")
    ? "@repo/ui/lib/utils"
    : "@/platform/ui/lib/utils";
  let localizedImports = 0;
  const files = ["dialog", "toggle-group", "checkbox", "avatar", "alert-dialog"].map((name) => {
    const template = primitives.find((entry) => entry.path.endsWith(`/ui/${name}.tsx`));
    if (!template) throw new Error(`Missing shared account primitive: ${name}`);
    let content = template.content;
    for (const specifier of ['"../../lib/translations.js"', '"../../lib/translations"']) {
      if (!content.includes(specifier)) continue;
      localizedImports += content.split(specifier).length - 1;
      content = content.replaceAll(specifier, JSON.stringify(translationImport));
    }
    const utilsSpecifiers = ['"../../lib/utils.js"', '"../../lib/utils"'];
    const matchedUtils = utilsSpecifiers.filter((specifier) => content.includes(specifier));
    if (matchedUtils.length === 0) {
      throw new Error(`Shared account primitive ${name} is missing its utils import`);
    }
    for (const specifier of matchedUtils) {
      content = content.replaceAll(specifier, JSON.stringify(utilitiesImport));
    }
    return file(`${sourceRoot}/components/ui/${name}.tsx`, content);
  });
  if (localizedImports === 0) {
    throw new Error("Desktop account controls found no translations import to rewrite");
  }
  return files;
}
