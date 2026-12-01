import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BillingProviderName } from "../../src/lib/addons.js";
import type { ProjectConfig } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";

type GeneratedFile = { path: string; content: string };

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function generated(
  mode: "monorepo" | "single",
  options: {
    billing?: BillingProviderName[];
    deploy?: "none" | "docker" | "fly" | "vercel";
    agent?: boolean;
    jobs?: boolean;
    storage?: boolean;
  } = {},
): GeneratedFile[] {
  return generateProjectFiles({
    name: "harness-life",
    version: "0.1.0",
    runtime: "bun",
    mode,
    framework: "nextjs",
    database: "postgres",
    apps: ["web"],
    billing: options.billing ?? [],
    features: options.agent === false ? [] : ["agent"],
    agent: options.agent ?? true,
    auth: true,
    api: true,
    deploy: options.deploy ?? "none",
    jobs: options.jobs,
    storage: options.storage,
  } as ProjectConfig) as GeneratedFile[];
}

function content(files: readonly GeneratedFile[], path: string): string {
  const result = files.find((file) => file.path === path)?.content;
  if (result === undefined) throw new Error(`Missing generated file ${path}`);
  return result;
}

describe("Harness and Next lifecycle", () => {
  test("monorepo gives integrated dev/start ownership to web and retains explicit diagnostics", () => {
    const files = generated("monorepo");
    const root = JSON.parse(content(files, "package.json")) as {
      scripts: Record<string, string>;
    };
    const harness = JSON.parse(content(files, "apps/harness/package.json")) as {
      scripts: Record<string, string>;
    };

    expect(root.scripts.dev).toBe("turbo run dev");
    expect(root.scripts.start).toBe("bun --env-file=.env.local run start:production");
    expect(root.scripts["start:web"]).toBe("bun run --cwd apps/web start");
    expect(root.scripts["start:harness"]).toBe("node apps/harness/.output/server/index.mjs");
    expect(root.scripts["start:production"]).toBe("bun scripts/start-production.mjs");
    expect(root.scripts.build).toBe("bun scripts/build-with-harness.mjs");
    expect(root.scripts["harness:build"]).toBe(
      "bun --env-file=.env.local run --cwd apps/harness build",
    );
    expect(root.scripts["harness:dev"]).toBe(
      "bun --env-file=.env.local run --cwd apps/harness dev:diagnostic",
    );
    expect(root.scripts["harness:start"]).toBe(
      "bun --env-file=.env.local run --cwd apps/harness start:diagnostic",
    );
    expect(harness.scripts.dev).toBeUndefined();
    expect(harness.scripts.start).toBeUndefined();
    expect(harness.scripts["dev:diagnostic"]).toBe("node ../../scripts/harness-dev.mjs");
    expect(harness.scripts["start:diagnostic"]).toBe("node .output/server/index.mjs");

    const orchestrator = content(files, "scripts/build-with-harness.mjs");
    expect(orchestrator).toContain("if (!isVercel)");
    expect(orchestrator).toContain('"--filter=" + HARNESS_PACKAGE_NAME');
    expect(orchestrator).toContain('"--filter=!" + HARNESS_PACKAGE_NAME');
  });

  test("monorepo Bun cwd scripts execute their target and fail when it is missing", () => {
    const generatedRoot = JSON.parse(content(generated("monorepo"), "package.json")) as {
      scripts: Record<string, string>;
    };
    const root = mkdtempSync(join(tmpdir(), "ghostinit-harness-cwd-"));
    roots.push(root);
    mkdirSync(join(root, "apps", "web"), { recursive: true });
    mkdirSync(join(root, "apps", "harness"), { recursive: true });
    writeFileSync(
      join(root, "probe.mjs"),
      `const marker = process.env.MARKER;
if (!marker) throw new Error("MARKER is required");
await Bun.write(marker, process.argv[2] || "missing-label");
`,
    );
    const harnessScripts = {
      build: "bun ../../probe.mjs harness-build",
      "dev:diagnostic": "bun ../../probe.mjs harness-dev",
      "start:diagnostic": "bun ../../probe.mjs harness-start",
    };
    writeFileSync(
      join(root, "apps", "web", "package.json"),
      JSON.stringify({ private: true, scripts: { start: "bun ../../probe.mjs web-start" } }),
    );
    writeFileSync(
      join(root, "apps", "harness", "package.json"),
      JSON.stringify({ private: true, scripts: harnessScripts }),
    );
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({
        private: true,
        scripts: Object.fromEntries(
          ["start:web", "harness:build", "harness:dev", "harness:start"].map((name) => [
            name,
            generatedRoot.scripts[name],
          ]),
        ),
      }),
    );
    writeFileSync(join(root, ".env.local"), "");

    for (const [script, label] of [
      ["start:web", "web-start"],
      ["harness:build", "harness-build"],
      ["harness:dev", "harness-dev"],
      ["harness:start", "harness-start"],
    ] as const) {
      const marker = join(root, `${script.replace(":", "-")}.txt`);
      const result = spawnSync(process.execPath, ["run", script], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, MARKER: marker },
        shell: false,
        timeout: 10_000,
        windowsHide: true,
      });
      expect(result.error, result.stderr).toBeUndefined();
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      expect(readFileSync(marker, "utf8")).toBe(label);
    }

    writeFileSync(
      join(root, "apps", "harness", "package.json"),
      JSON.stringify({ private: true, scripts: {} }),
    );
    const missingMarker = join(root, "missing.txt");
    const missing = spawnSync(process.execPath, ["run", "harness:build"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, MARKER: missingMarker },
      shell: false,
      timeout: 10_000,
      windowsHide: true,
    });
    expect(missing.status).not.toBe(0);
    expect(`${missing.stdout}\n${missing.stderr}`).toContain('Script not found "build"');
    expect(existsSync(missingMarker)).toBe(false);
  });

  test("single builds Harness before Next and supervises one private production runtime", () => {
    const files = generated("single");
    const root = JSON.parse(content(files, "package.json")) as {
      scripts: Record<string, string>;
    };

    expect(root.scripts.build).toBe("bun scripts/build-with-harness.mjs");
    expect(root.scripts["build:web"]).toContain("next build");
    expect(root.scripts.dev).toBe("bun scripts/start-development.mjs");
    expect(root.scripts["dev:web"]).toContain("next dev");
    expect(root.scripts.start).toBe("bun --env-file=.env.local run start:production");
    expect(root.scripts["start:web"]).toContain("next start");
    expect(root.scripts["start:harness"]).toBe("node .output/server/index.mjs");
    expect(root.scripts["harness:build"]).toBe("eve build");
    expect(root.scripts["harness:dev"]).toBe("node scripts/harness-dev.mjs");
    expect(root.scripts["harness:start"]).toBe("node .output/server/index.mjs");

    const orchestrator = content(files, "scripts/build-with-harness.mjs");
    expect(orchestrator).toContain("else if (!isVercel)");
    expect(orchestrator).toContain('run(["run", "build:web"])');
  });

  test("discovers one file per schedule and gates Chargily renewal", () => {
    const withoutChargily = generated("monorepo");
    const withoutSchedulePaths = withoutChargily
      .map(({ path }) => path)
      .filter((path) => path.startsWith("apps/harness/agent/schedules/"));
    expect(withoutSchedulePaths).toEqual(["apps/harness/agent/schedules/sync-check.md"]);
    expect(withoutChargily.map(({ path }) => path)).toContain(
      "apps/harness/examples/schedules/sync-check.ts",
    );
    expect(withoutChargily.map(({ path }) => path)).not.toContain(
      "apps/harness/agent/schedules/sync-check.example.ts",
    );

    const withChargily = generated("monorepo", { billing: ["chargily"] });
    const schedulePaths = withChargily
      .map(({ path }) => path)
      .filter((path) => path.startsWith("apps/harness/agent/schedules/"));
    expect(schedulePaths.sort()).toEqual(
      [
        "apps/harness/agent/schedules/billing-renewal.md",
        "apps/harness/agent/schedules/sync-check.md",
      ].sort(),
    );
    expect(withChargily.map(({ path }) => path)).toContain(
      "apps/harness/examples/schedules/billing-renewal.ts",
    );
  });

  test("emits Harness server env contract only when Harness is selected", () => {
    const files = generated("monorepo");
    const example = content(files, ".env.example");
    const local = content(files, ".env.local");
    const turbo = content(files, "turbo.json");
    const schema = content(files, "packages/config/src/server-schema.ts");

    for (const key of [
      "AI_GATEWAY_API_KEY",
      "HARNESS_INTERNAL_AUTH_SECRET",
      "EVE_NEXT_PRODUCTION_ORIGIN",
      "EVE_NEXT_PRODUCTION_PORT",
    ]) {
      expect(example).toContain(`${key}=`);
      expect(local).toContain(`${key}=`);
      expect(turbo).toContain(`"${key}"`);
      expect(schema).toContain(`${key}:`);
    }
    expect(local).toMatch(/HARNESS_INTERNAL_AUTH_SECRET=[A-Za-z0-9_-]{43}/);

    const withoutHarness = generated("monorepo", { agent: false });
    expect(content(withoutHarness, ".env.example")).not.toContain("HARNESS_INTERNAL_AUTH_SECRET");
    expect(content(withoutHarness, "turbo.json")).not.toContain("EVE_NEXT_PRODUCTION_PORT");
  });

  test("self-host targets persist Workflow data and document proxy routes", () => {
    const monorepoDocker = generated("monorepo", { deploy: "docker" });
    expect(content(monorepoDocker, "Dockerfile")).not.toContain("VOLUME [");
    expect(
      content(monorepoDocker, "Dockerfile")
        .split("\n")
        .find((line) => line.startsWith("RUN mkdir -p")),
    ).toContain("/app/apps/harness/.eve/.workflow-data");
    expect(content(monorepoDocker, "Dockerfile")).toContain("USER 1000:1000");
    expect(content(monorepoDocker, ".dockerignore")).toContain("**/.eve");
    const compose = Bun.YAML.parse(content(monorepoDocker, "compose.production.yml")) as {
      services: { app: { volumes: string[]; stop_grace_period: string } };
      volumes: { harness_workflow_data: { name: string } };
    };
    expect(compose.services.app.volumes).toEqual([
      "harness_workflow_data:/app/apps/harness/.eve/.workflow-data",
    ]);
    expect(compose.services.app.stop_grace_period).toBe("30s");
    expect(compose.volumes.harness_workflow_data.name).toContain("harness_workflow_data");
    expect(content(monorepoDocker, "docs/DOCKER_DEPLOYMENT.md")).toContain("docker stop --time 30");

    const singleFly = generated("single", { deploy: "fly" });
    expect(content(singleFly, "fly.toml")).toContain('source = "harness_workflow_data"');
    expect(content(singleFly, "fly.toml")).toContain('destination = "/app/.eve/.workflow-data"');
    expect(content(singleFly, "fly.toml")).toContain("auto_stop_machines = false");
    expect(content(singleFly, "fly.toml")).toContain("min_machines_running = 1");
    expect(() => Bun.TOML.parse(content(singleFly, "fly.toml"))).not.toThrow();
    const guide = content(singleFly, "docs/HARNESS_SELF_HOSTING.md");
    expect(guide).toContain("/.well-known/workflow/");
    expect(guide).toContain("AI_GATEWAY_API_KEY");
    expect(guide).toContain("one Agent/web replica");
  });

  test("Docker and Fly supervisors keep Harness under the integrated web owner", () => {
    const docker = generated("monorepo", { deploy: "docker", jobs: true, storage: true });
    const root = JSON.parse(content(docker, "package.json")) as {
      scripts: Record<string, string>;
    };
    expect(root.scripts["start:web"]).toBe("bun run --cwd apps/web start");
    const supervisor = content(docker, "scripts/start-production.mjs");
    expect(supervisor).toContain(
      '["start:web", "start:harness", "jobs:start", "storage:cleanup-worker"]',
    );
    expect(supervisor).toContain('const HARNESS_PROCESS_SCRIPT = "start:harness"');

    const fly = generated("monorepo", { deploy: "fly", jobs: true, storage: true });
    expect(content(fly, "fly.toml")).toContain('app = "bun run start:production"');
    expect(content(fly, "fly.toml")).not.toContain('jobs = "bun run jobs:start"');
  });

  test("Bun applications supply genuine Node for the private Harness runtime in containers", () => {
    for (const mode of ["monorepo", "single"] as const) {
      for (const framework of ["nextjs", "tanstack-start"] as const) {
        const files = generateProjectFiles({
          name: "harness-node-vendor",
          version: "0.1.0",
          runtime: "bun",
          mode,
          framework,
          database: "postgres",
          apps: ["web"],
          billing: [],
          features: ["agent"],
          agent: true,
          auth: true,
          api: true,
          deploy: "docker",
        } as ProjectConfig);
        const docker = content(files, "Dockerfile");
        expect(docker).toContain("FROM node:");
        expect(docker).toContain("-bookworm-slim");
        expect(docker).toContain("COPY --from=bun-runtime /usr/local/bin/bun /usr/local/bin/bun");
        const manifest = JSON.parse(content(files, "package.json")) as {
          scripts: Record<string, string>;
        };
        if (mode === "single" && framework === "tanstack-start") {
          expect(manifest.scripts["start:harness"]).toBe("bun scripts/harness-command.mjs start");
          expect(content(files, "scripts/harness-command.mjs")).toContain(
            'run([entrypoint], harnessEnvironment, "node")',
          );
          expect(content(files, "nitro.config.ts")).toContain(
            "? (process.env.VERCEL ? 'vercel' : 'node-server') : 'bun'",
          );
        } else {
          expect(manifest.scripts["start:harness"]).toBe(
            mode === "single"
              ? "node .output/server/index.mjs"
              : "node apps/harness/.output/server/index.mjs",
          );
          expect(
            content(
              files,
              mode === "single" ? "nitro.config.mjs" : "apps/harness/nitro.config.mjs",
            ),
          ).toContain('preset: process.env.VERCEL ? "vercel" : "node-server"');
        }
        if (framework === "tanstack-start") {
          const web =
            mode === "single"
              ? manifest
              : (JSON.parse(content(files, "apps/web/package.json")) as {
                  scripts: Record<string, string>;
                });
          expect(web.scripts[mode === "single" ? "start:web" : "start"]).toBe(
            "bun .output/server/index.mjs",
          );
        }
      }
    }
  });
});
