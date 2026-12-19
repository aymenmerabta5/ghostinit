import { file, type TemplateFile } from "../shared.js";
import type { BillingProviderName } from "../../lib/addons.js";
import { harnessPackageJson } from "./package.js";
import {
  harnessGitignore,
  harnessNitroConfig,
  harnessReadme,
  harnessTsconfig,
  harnessVercelIgnore,
} from "./config.js";
import {
  harnessAgentFile,
  harnessAiGatewayHookFile,
  harnessInstructionsFile,
  harnessSandboxFile,
} from "./agent/core.js";
import { toolScaffoldModule } from "./tools/scaffold.js";
import { toolCheckArchitecture } from "./tools/check.js";
import { toolSyncRegistries } from "./tools/sync.js";
import { toolListModules } from "./tools/list.js";
import { toolDbMigrate } from "./tools/db.js";
import { skillGhostinitWorkflow } from "./skills/workflow.js";
import { skillModuleDesign } from "./skills/module-design.js";
import { channelHarness } from "./channels/channel.js";
import { scheduleSyncCheck, scheduleSyncCheckExample } from "./schedules/sync-check.js";
import { scheduleBillingRenewal, scheduleBillingRenewalExample } from "./schedules/billing.js";
import { harnessSandboxRuntimeProbeFile, harnessSandboxRuntimeTestFile } from "./sandbox-test.js";

export function harnessFiles(
  projectName: string,
  runtime: "node" | "bun" = "bun",
  selectedBilling: readonly BillingProviderName[] = [],
): TemplateFile[] {
  const isBun = runtime === "bun";
  return [
    harnessPackageJson(projectName, isBun),
    harnessNitroConfig(),
    harnessTsconfig(),
    harnessGitignore(),
    harnessVercelIgnore(),
    harnessReadme(projectName),
    file(
      "apps/harness/tests/agent.test.ts",
      `import { describe, expect, it } from "bun:test";
import agent from "../agent/agent.js";

describe("Harness agent smoke", () => {
  it("loads the generated agent definition", () => {
    expect(agent).toBeDefined();
  });
});
`,
    ),
    harnessAgentFile(),
    harnessAiGatewayHookFile(),
    harnessSandboxFile(),
    harnessSandboxRuntimeTestFile(),
    harnessSandboxRuntimeProbeFile(),
    harnessInstructionsFile(projectName),
    toolScaffoldModule(),
    toolCheckArchitecture(),
    toolSyncRegistries(),
    toolListModules(),
    toolDbMigrate(),
    skillGhostinitWorkflow(),
    skillModuleDesign(),
    channelHarness(projectName),
    scheduleSyncCheck(),
    scheduleSyncCheckExample(),
    ...(selectedBilling.includes("chargily")
      ? [scheduleBillingRenewal(), scheduleBillingRenewalExample()]
      : []),
  ];
}

export { harnessPackageJson } from "./package.js";
