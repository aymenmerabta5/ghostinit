import type { TemplateFile } from "../../shared.js";
import {
  servicesFiles,
  emailFiles as genEmailFiles,
  i18nFiles as genI18nFiles,
} from "./core-services-aggregator.js";
import { harnessFiles as genHarnessFiles } from "./harness-aggregator.js";
import type { AddonInstallerMap, BillingProviderName, FrameworkName } from "../../../lib/addons.js";

type Runtime = "node" | "bun";

export function servicesComposerFiles(
  projectName: string,
  runtime: Runtime,
  addons: AddonInstallerMap,
  hasHarness: boolean,
  hasI18n: boolean,
  framework: FrameworkName = "nextjs",
  hasEmail = true,
  selectedBilling: readonly BillingProviderName[] = [],
): TemplateFile[] {
  const out: TemplateFile[] = [];
  out.push(...servicesFiles({ mode: "monorepo", runtime, framework, addons }, runtime));
  if (hasEmail) {
    out.push(...genEmailFiles({ mode: "monorepo", runtime, i18n: hasI18n }, runtime));
  }
  if (hasI18n) out.push(...genI18nFiles(runtime, addons, framework));
  if (hasHarness) {
    out.push(...genHarnessFiles(projectName, runtime, selectedBilling));
  }
  return out;
}
