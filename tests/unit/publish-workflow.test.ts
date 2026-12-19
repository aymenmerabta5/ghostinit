import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runtime } from "../../packages/versions/src/index.js";

const root = resolve(import.meta.dir, "../..");

type Step = {
  name?: string;
  if?: string | boolean;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};

type Workflow = {
  on: {
    workflow_run?: { workflows: string[]; types: string[]; branches: string[] };
    workflow_dispatch?: unknown;
    pull_request?: unknown;
    push?: unknown;
  };
  permissions?: Record<string, string>;
  concurrency?: { group: string; "cancel-in-progress": boolean | string };
  jobs: Record<
    string,
    {
      if?: string;
      environment?: { name: string } | string;
      "runs-on"?: string;
      "timeout-minutes"?: number;
      steps: Step[];
    }
  >;
};

const source = readFileSync(resolve(root, ".github/workflows/publish.yml"), "utf8");
const workflow = Bun.YAML.parse(source) as Workflow;
const job = workflow.jobs.publish;
if (!job) throw new Error("Publish workflow is missing its publish job");

const step = (name: string): Step => {
  const match = job.steps.find((candidate) => candidate.name === name);
  if (!match) throw new Error(`Publish workflow is missing the step: ${name}`);
  return match;
};

test("publishes only after CI and E2E are green on the default branch for the same commit", () => {
  // The trigger has no branch filter: `on` cannot resolve the default branch,
  // so the gate step is the single source of that decision.
  expect(workflow.on.workflow_run).toEqual({
    workflows: ["CI", "E2E"],
    types: ["completed"],
  });
  expect(workflow.on.workflow_dispatch).toBeDefined();
  expect(workflow.on.pull_request).toBeUndefined();
  expect(workflow.on.push).toBeUndefined();
  expect(workflow.permissions).toEqual({ contents: "read", actions: "read" });
  expect(workflow.concurrency).toEqual({
    group: "ghostinit-npm-publish",
    "cancel-in-progress": false,
  });
  expect(job.environment).toBe("npm-publish");
  expect(job["runs-on"]).toBe("ubuntu-latest");
  expect(job["timeout-minutes"]).toBe(60);

  const gate = step("Resolve the exact commit and require green gates");
  expect(gate.run).toContain("gh run list");
  expect(gate.run).toContain('--workflow "$workflow"');
  expect(gate.run).toContain("CI E2E");
  expect(gate.run).toContain("headSha");
  expect(gate.run).toContain("Refusing to publish before every blocking workflow is green.");
});

test("rejects fork-originated runs, unprotected dispatches, and backwards versions", () => {
  const gate = step("Resolve the exact commit and require green gates");
  expect(gate.env?.WORKFLOW_EVENT).toBe("${{ github.event.workflow_run.event }}");
  expect(gate.env?.WORKFLOW_BRANCH).toBe("${{ github.event.workflow_run.head_branch }}");
  expect(gate.env?.WORKFLOW_HEAD_REPOSITORY).toBe(
    "${{ github.event.workflow_run.head_repository.full_name }}",
  );
  expect(gate.run).toContain('"$WORKFLOW_EVENT" != "push"');
  expect(gate.run).toContain('"$WORKFLOW_BRANCH" != "$DEFAULT_BRANCH"');
  expect(gate.run).toContain('"$WORKFLOW_HEAD_REPOSITORY" != "$REPO"');
  expect(gate.run).toContain("--event push");
  expect(gate.run).toContain('--branch "$DEFAULT_BRANCH"');

  const policy = step("Require the protected default branch for manual runs");
  expect(policy.if).toBe("github.event_name == 'workflow_dispatch'");
  expect(policy.run).toContain('"$DISPATCH_REF" != "refs/heads/$DEFAULT_BRANCH"');
  expect(policy.run).toContain('"$REF_PROTECTED" != "true"');

  const checkout = job.steps.find(({ uses }) => uses?.startsWith("actions/checkout@"));
  expect(checkout?.uses).toMatch(/^actions\/checkout@[a-f0-9]{40}$/);
  expect(checkout?.with?.["allow-unsafe-pr-checkout"]).toBe(false);

  const ordering = step("Refuse to move the latest tag backwards");
  expect(ordering.run).toContain("sort -V");
  expect(ordering.run).toContain("a release must move forward");

  const verify = step("Verify the published version");
  expect(verify.run).toContain('npm view "ghostinit@$VERSION" version');
});

test("checks out the gated commit and pins the reviewed toolchain", () => {
  const checkout = job.steps.find(({ uses }) => uses?.startsWith("actions/checkout@"));
  expect(checkout?.if).toBe("steps.gate.outputs.ready == 'true'");
  expect(checkout?.with?.ref).toBe("${{ steps.gate.outputs.sha }}");
  expect(checkout?.with?.["persist-credentials"]).toBe(false);

  const bun = job.steps.find(({ uses }) => uses?.startsWith("oven-sh/setup-bun@"));
  expect(bun?.with?.["bun-version"]).toBe(runtime.bun);

  const node = job.steps.find(({ uses }) => uses?.startsWith("actions/setup-node@"));
  expect(node?.with?.["node-version"]).toBe("24.19.0");
  expect(node?.with?.["registry-url"]).toBe("https://registry.npmjs.org");
});

test("publishes the exact verified tarball and skips already published versions", () => {
  const version = step("Resolve and validate the release version");
  expect(version.run).toContain("require('./package.json').version");
  expect(version.run).toContain("ghostinitVersion");
  expect(version.run).toContain("packages/versions/src/index.ts");

  const skip = step("Skip an already published version");
  expect(skip.run).toContain('npm view "ghostinit@$VERSION" version');

  const build = step("Build and verify the release artifact");
  expect(build.run).toBe("bun run release:artifact");

  const checksum = step("Verify the release artifact checksum");
  expect(checksum.run).toContain('sha256sum --check "ghostinit-$VERSION.tgz.sha256"');

  const publish = step("Publish the verified tarball");
  expect(publish.env?.NODE_AUTH_TOKEN).toBe("${{ secrets.NPM_TOKEN }}");
  expect(publish.env?.NPM_CONFIG_TOKEN).toBe("${{ secrets.NPM_TOKEN }}");
  expect(publish.run).toContain(
    'bun publish --access public --registry https://registry.npmjs.org/ ".ghostinit-release/ghostinit-$VERSION.tgz"',
  );

  const verify = step("Verify the published version");
  expect(verify.run).toContain("npm view ghostinit version");
  expect(verify.run).toContain('[ "$latest" = "$VERSION" ]');
  expect(source).not.toContain("--provenance");
});
