import { describe, expect, test } from "bun:test";
import {
  resolveCreateConfig,
  type CreateResolutionInput,
} from "../../src/commands/create/resolution.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import { CORNERS as INSTALLED_CORNERS } from "../../scripts/test-generated.js";

/**
 * Turn one installed corner's CLI arguments into the same resolution input the
 * `create` command builds. Unknown flags throw: adding a flag to the corner
 * catalog must update this mapper (and therefore the smoke coverage), never
 * silently skip the corner.
 */
function resolutionInput(cornerId: string, args: readonly string[]): CreateResolutionInput {
  const input: {
    -readonly [K in keyof CreateResolutionInput]: CreateResolutionInput[K];
  } = {
    name: `generated-${cornerId}`,
    runtime: "bun",
    mode: "monorepo",
    framework: "nextjs",
    billing: [],
    features: [],
    database: "postgres",
    databaseWasExplicit: false,
    apps: ["web"],
    preset: undefined,
    cache: "none",
    deploy: "none",
  };

  const booleanFlags: Record<string, () => void> = {
    "--with-auth": () => (input.withAuth = true),
    "--with-api": () => (input.withApi = true),
    "--with-email": () => (input.withEmail = true),
    "--with-analytics": () => (input.withAnalytics = true),
    "--with-agent": () => (input.withAgent = true),
    "--with-i18n": () => (input.withI18n = true),
    "--with-pdf": () => (input.withPdf = true),
    "--with-messaging": () => (input.withMessaging = true),
    "--with-storage": () => (input.withStorage = true),
    "--with-notifications": () => (input.withNotifications = true),
    "--with-jobs": () => (input.withJobs = true),
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index] ?? "";
    if (!argument.startsWith("--")) {
      throw new Error(`${cornerId}: unexpected positional argument ${argument}`);
    }
    const setBoolean = booleanFlags[argument];
    if (setBoolean) {
      setBoolean();
      continue;
    }
    const value = args[index + 1];
    if (value === undefined) throw new Error(`${cornerId}: ${argument} requires a value`);
    index += 1;

    switch (argument) {
      case "--mode":
        input.mode = value as CreateResolutionInput["mode"];
        break;
      case "--framework":
        input.framework = value as CreateResolutionInput["framework"];
        break;
      case "--runtime":
        input.runtime = value as CreateResolutionInput["runtime"];
        break;
      case "--database":
        input.database = value as CreateResolutionInput["database"];
        input.databaseWasExplicit = true;
        break;
      case "--billing":
        // `all` is invalid in the create CLI; the corner catalog expands it
        // before CORNERS is exported.
        if (value === "all") throw new Error(`${cornerId}: --billing all must be expanded`);
        input.billing = (
          value === "none" ? [] : value.split(",")
        ) as CreateResolutionInput["billing"];
        break;
      case "--features":
        input.features = value.split(",") as CreateResolutionInput["features"];
        break;
      case "--apps":
        input.apps = value.split(",") as CreateResolutionInput["apps"];
        break;
      case "--preset":
        input.preset = value as CreateResolutionInput["preset"];
        break;
      case "--cache":
        input.cache = value as CreateResolutionInput["cache"];
        break;
      case "--deploy":
        input.deploy = value as CreateResolutionInput["deploy"];
        break;
      case "--feature-flags":
        input.featureFlags = value as CreateResolutionInput["featureFlags"];
        break;
      default:
        throw new Error(`${cornerId}: unknown corner flag ${argument}`);
    }
  }
  return input;
}

const UNIT_TEST_PATH = /(?:^|\/)tests\/.*\.(?:test|spec)\.[cm]?[jt]sx?$/;

describe("generated root test smoke coverage", () => {
  test("every installed corner has a real assertion for each Bun test task", () => {
    for (const corner of INSTALLED_CORNERS) {
      const resolution = resolveCreateConfig(resolutionInput(corner.id, corner.args));
      if (!resolution.ok) throw new Error(`${corner.id}: ${resolution.message}`);
      const files = generateProjectFiles(resolution.config, { dryRun: false });
      const unitTests = files.filter((file) => UNIT_TEST_PATH.test(file.path));
      const problems: string[] = [];

      for (const file of files) {
        if (!file.path.endsWith("package.json")) continue;
        const manifest = JSON.parse(file.content) as { scripts?: Record<string, string> };
        const command = manifest.scripts?.test;
        if (!command || command.startsWith("turbo ")) continue;
        if (command.includes("passWithNoTests")) {
          problems.push(`${file.path}: passWithNoTests is forbidden`);
          continue;
        }
        const packageRoot =
          file.path === "package.json" ? "" : file.path.slice(0, -"package.json".length);
        const hasPlaywrightSpecs = files.some(
          (candidate) =>
            candidate.path.startsWith(`${packageRoot}e2e/`) && candidate.path.endsWith(".spec.ts"),
        );
        if (hasPlaywrightSpecs && command === "bun test") {
          problems.push(`${file.path}: bun:test discovery includes Playwright specs`);
          continue;
        }
        const expectedTestRoot = command.includes("bun test tests")
          ? `${packageRoot}tests/`
          : packageRoot;
        const smoke = unitTests.find((candidate) => candidate.path.startsWith(expectedTestRoot));
        if (!smoke) {
          problems.push(`${file.path}: ${command} has no emitted test`);
          continue;
        }
        if (!/\b(?:it|test)\s*\(/.test(smoke.content) || !/\bexpect\s*\(/.test(smoke.content)) {
          problems.push(`${smoke.path}: smoke test has no executable assertion`);
        }
      }

      expect(problems, corner.id).toEqual([]);
    }
  });
});
