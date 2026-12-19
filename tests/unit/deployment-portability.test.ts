import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runtime } from "../../packages/versions/src/index.js";
import { ENV_PLACEHOLDERS } from "../../src/lib/env-manifest.js";
import type { ProjectConfig } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import {
  DEPLOY_WEB_RUNTIME_GUARD_PATH,
  deployFiles,
  vercelBunRuntimeSelector,
} from "../../src/templates/root/deploy.js";

function content(files: ReadonlyArray<{ path: string; content: string }>, path: string): string {
  const value = files.find((file) => file.path === path)?.content;
  if (value === undefined) throw new Error(`Missing generated file: ${path}`);
  return value;
}

function runBun(script: string, cwd: string) {
  return spawnSync(process.execPath, [script], {
    cwd,
    encoding: "utf8",
    env: process.env,
    shell: false,
    windowsHide: true,
  });
}

function writeInstalledPackage(
  root: string,
  storeEntry: string,
  name: string,
  workspace?: string,
): void {
  const nodeModules = workspace
    ? join(root, workspace, "node_modules")
    : join(root, "node_modules");
  const packageRoot = name.startsWith("@")
    ? join(nodeModules, ".bun", storeEntry, "node_modules", ...name.split("/"))
    : join(nodeModules, ".bun", storeEntry, "node_modules", name);
  mkdirSync(packageRoot, { recursive: true });
  writeFileSync(join(packageRoot, "package.json"), `${JSON.stringify({ name })}\n`);
}

function frontendConfig(
  mode: "monorepo" | "single",
  framework: "nextjs" | "tanstack-start",
  deploy: "docker" | "fly",
): ProjectConfig {
  return {
    name: `portable-${mode}-${framework}`,
    version: "0.1.0",
    runtime: "bun",
    mode,
    preset: "frontend",
    framework,
    database: "none",
    apps: ["web"],
    billing: [],
    features: [],
    auth: false,
    api: false,
    email: false,
    analytics: false,
    deploy,
  } as ProjectConfig;
}

describe("production deployment portability", () => {
  test("keeps Vercel on its valid managed Bun line and exact build toolchain", () => {
    const files = deployFiles("vercel-bun", "vercel", "bun", {
      mode: "monorepo",
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    const vercel = JSON.parse(content(files, "apps/web/vercel.json")) as {
      bunVersion: string;
      installCommand: string;
      buildCommand: string;
    };

    expect(vercelBunRuntimeSelector(runtime.bun)).toBe("1.4.x");
    expect(vercel).toMatchObject({
      bunVersion: "1.4.x",
      installCommand: `cd ../.. && bunx bun@${runtime.bun} scripts/require-bun-lock.mjs && bunx bun@${runtime.bun} run audit:lock && bunx bun@${runtime.bun} install --frozen-lockfile`,
      buildCommand: `cd ../.. && bunx bun@${runtime.bun} scripts/require-bun-lock.mjs && bunx bun@${runtime.bun} scripts/build-deployment.mjs`,
    });
    const guide = content(files, "docs/VERCEL_DEPLOYMENT.md");
    expect(guide).toContain("manages its patch version automatically");
    expect(guide).toContain(`exact Bun \`${runtime.bun}\``);
    expect(guide).toContain("Docker and Fly remain the targets for a byte-exact runtime");
  });

  test("co-locates vercel.json with Vercel's documented monorepo Root Directory", () => {
    for (const selectedRuntime of ["bun", "node"] as const) {
      const monorepo = deployFiles("vercel-layout", "vercel", selectedRuntime, {
        mode: "monorepo",
        database: "postgres",
        framework: "nextjs",
        apps: ["web"],
        api: true,
        messaging: false,
        jobs: false,
        storage: false,
      });
      expect(monorepo.some(({ path }) => path === "vercel.json")).toBe(false);
      const monorepoConfig = JSON.parse(content(monorepo, "apps/web/vercel.json")) as {
        installCommand: string;
        buildCommand: string;
        outputDirectory: string;
      };
      // The output directory is relative to the Root Directory (apps/web).
      expect(monorepoConfig.outputDirectory).toBe(".next");
      for (const command of [monorepoConfig.installCommand, monorepoConfig.buildCommand]) {
        expect(command.startsWith("cd ../.. && "), command).toBe(true);
      }
      const guide = content(monorepo, "docs/VERCEL_DEPLOYMENT.md");
      expect(guide).toContain("Root Directory");
      expect(guide).toContain("apps/web/vercel.json");
      expect(guide).toContain("cd ../..");

      const single = deployFiles("vercel-layout", "vercel", selectedRuntime, {
        mode: "single",
        database: "postgres",
        framework: "nextjs",
        apps: ["web"],
        api: true,
        messaging: false,
        jobs: false,
        storage: false,
      });
      expect(single.some(({ path }) => path === "apps/web/vercel.json")).toBe(false);
      const singleConfig = JSON.parse(content(single, "vercel.json")) as {
        installCommand: string;
        buildCommand: string;
        outputDirectory: string;
      };
      expect(singleConfig.outputDirectory).toBe(".next");
      for (const command of [singleConfig.installCommand, singleConfig.buildCommand]) {
        expect(command.startsWith("cd "), command).toBe(false);
      }
      expect(content(single, "docs/VERCEL_DEPLOYMENT.md")).toContain(
        "Set the Vercel project Root Directory to `the repository root`",
      );
    }
  });

  for (const selectedRuntime of ["bun", "node"] as const) {
    test(`${selectedRuntime} image builds with ephemeral configuration and runs readably as uid 1000`, () => {
      const files = deployFiles("container-app", "docker", selectedRuntime, {
        mode: "monorepo",
        database: "postgres",
        framework: "nextjs",
        apps: ["web"],
        api: true,
        messaging: false,
        jobs: true,
        storage: true,
      });
      const dockerfile = content(files, "Dockerfile");

      expect(dockerfile).toContain(`FROM oven/bun:${runtime.bun}`);
      expect(dockerfile).toContain("--mount=type=secret,id=ghostinit_env,required=false");
      expect(dockerfile).toContain("--mount=type=secret,id=ghostinit_env_b64,required=false");
      expect(dockerfile).toContain(
        "bun --env-file=/run/secrets/ghostinit_env scripts/build-deployment.mjs",
      );
      expect(dockerfile).toContain("await Bun.write(process.argv[1]");
      expect(dockerfile).not.toContain("base64 -d");
      expect(dockerfile).toContain("COPY --from=base --chown=1000:1000 /app ./");
      expect(dockerfile).toContain(
        "RUN bun install --production --frozen-lockfile --filter='./' --filter='web...' --filter='@repo/jobs-runtime...' --filter='@repo/api...'",
      );
      expect(dockerfile).toContain("RUN bun pm pkg delete scripts.prepare");
      expect(dockerfile).not.toContain(
        "bun install --production --frozen-lockfile --ignore-scripts",
      );
      expect(dockerfile).toContain(`RUN bun ${DEPLOY_WEB_RUNTIME_GUARD_PATH}`);
      expect(dockerfile).toContain("USER 1000:1000");
      expect(dockerfile).not.toMatch(/COPY[^\n]*\.env/);
      expect(dockerfile).not.toContain("BETTER_AUTH_SECRET=");
      expect(dockerfile).not.toContain("POSTGRES_PASSWORD=");
      expect(dockerfile).not.toContain("REPLACE_WITH");
    });
  }

  test("multi-app web deploys build only the web dependency closure", () => {
    const profile = {
      mode: "monorepo" as const,
      database: "postgres" as const,
      framework: "nextjs" as const,
      apps: ["web", "mobile", "desktop"] as const,
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
      agent: false,
    };

    for (const target of ["docker", "fly", "vercel"] as const) {
      const files = deployFiles("multi-app", target, "bun", profile);
      const script = content(files, "scripts/build-deployment.mjs");
      expect(script, target).toContain('const filters = ["--filter=web..."]');
      expect(script, target).not.toContain('"--filter=mobile');
      expect(script, target).not.toContain('"--filter=desktop');

      const invocations: string[][] = [];
      const executable = script.replace(
        /^import \{ spawnSync \} from "node:child_process";\r?\n/,
        "",
      );
      new Function("spawnSync", "Bun", "process", executable)(
        (_executable: string, args: string[]) => {
          invocations.push(args);
          return { status: 0 };
        },
        { version: runtime.bun },
        {
          cwd: () => "/workspace",
          env: {},
          execPath: "/bin/bun",
          exit(code: number) {
            throw new Error(`unexpected exit ${code}`);
          },
        },
      );
      expect(invocations, target).toEqual([
        ["x", "--no-install", "turbo", "run", "build", "--filter=web..."],
      ]);

      if (target === "vercel") {
        const vercel = JSON.parse(content(files, "apps/web/vercel.json")) as {
          buildCommand: string;
        };
        expect(vercel.buildCommand).toBe(
          `cd ../.. && bunx bun@${runtime.bun} scripts/require-bun-lock.mjs && bunx bun@${runtime.bun} scripts/build-deployment.mjs`,
        );
      } else {
        const dockerfile = content(files, "Dockerfile");
        expect(dockerfile, target).toContain(
          "bun --env-file=/run/secrets/ghostinit_env scripts/build-deployment.mjs",
        );
        const build = dockerfile.indexOf(
          "bun --env-file=/run/secrets/ghostinit_env scripts/build-deployment.mjs",
        );
        const discardBuildDependencies = dockerfile.indexOf(
          "RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules tooling/*/node_modules",
        );
        const removePrepareHook = dockerfile.indexOf("RUN bun pm pkg delete scripts.prepare");
        const productionInstall = dockerfile.indexOf(
          "RUN bun install --production --frozen-lockfile --filter='./' --filter='web...'",
        );
        const dependencyGuard = dockerfile.indexOf(`RUN bun ${DEPLOY_WEB_RUNTIME_GUARD_PATH}`);
        const nativeRoots = dockerfile.indexOf("RUN rm -rf apps/mobile apps/desktop");
        const runtimeCopy = dockerfile.indexOf("COPY --from=base --chown=1000:1000 /app ./");
        expect(build, target).toBeGreaterThanOrEqual(0);
        expect(discardBuildDependencies, target).toBeGreaterThan(build);
        expect(removePrepareHook, target).toBeGreaterThan(discardBuildDependencies);
        expect(productionInstall, target).toBeGreaterThan(removePrepareHook);
        expect(dependencyGuard, target).toBeGreaterThan(productionInstall);
        expect(nativeRoots, target).toBeGreaterThan(dependencyGuard);
        expect(runtimeCopy, target).toBeGreaterThan(nativeRoots);
        expect(dockerfile, target).toContain("RUN rm -rf apps/mobile apps/desktop");
        const dockerignore = content(files, ".dockerignore").split(/\r?\n/);
        expect(dockerignore, target).toContain("out");
        expect(dockerignore, target).toContain("apps/*/out");
        expect(dockerignore, target).not.toContain("**/out");
        expect(dockerignore, target).toContain("dist");
        expect(dockerignore, target).toContain("apps/*/dist");
        expect(dockerignore, target).toContain("packages/*/dist");
        expect(dockerignore, target).toContain("tooling/*/dist");
        expect(dockerignore, target).not.toContain("**/dist");
        expect(dockerignore, target).toContain("**/.expo");
      }
    }
  });

  test("keeps every supervised runtime workspace in the production install", () => {
    const profiles = [
      {
        name: "jobs-runtime",
        profile: {
          mode: "monorepo" as const,
          database: "postgres" as const,
          framework: "nextjs" as const,
          apps: ["web"] as const,
          api: false,
          messaging: false,
          jobs: true,
          storage: false,
          agent: false,
        },
        filters: ["--filter='@repo/jobs-runtime...'"],
      },
      {
        name: "storage-runtime",
        profile: {
          mode: "monorepo" as const,
          database: "postgres" as const,
          framework: "nextjs" as const,
          apps: ["web"] as const,
          api: false,
          messaging: false,
          jobs: false,
          storage: true,
          agent: false,
        },
        filters: ["--filter='@repo/api...'"],
      },
      {
        name: "harness-runtime",
        profile: {
          mode: "monorepo" as const,
          database: "postgres" as const,
          framework: "nextjs" as const,
          apps: ["web"] as const,
          api: true,
          messaging: false,
          jobs: false,
          storage: false,
          agent: true,
        },
        filters: ["--filter='harness-runtime-harness...'"],
      },
    ];

    for (const { name, profile, filters } of profiles) {
      const dockerfile = content(deployFiles(name, "docker", "bun", profile), "Dockerfile");
      const productionInstall = dockerfile
        .split(/\r?\n/)
        .find((line) => line.startsWith("RUN bun install --production"));
      expect(productionInstall, name).toBeDefined();
      expect(productionInstall, name).toContain("--filter='./'");
      expect(productionInstall, name).toContain("--filter='web...'");
      for (const filter of filters) expect(productionInstall, name).toContain(filter);
    }

    const single = content(
      deployFiles("single-runtime", "docker", "bun", {
        mode: "single",
        database: "postgres",
        framework: "nextjs",
        apps: ["web"],
        api: true,
        messaging: false,
        jobs: false,
        storage: false,
      }),
      "Dockerfile",
    );
    expect(single).toContain("RUN bun install --production --frozen-lockfile\n");
    expect(
      single.split(/\r?\n/).find((line) => line.startsWith("RUN bun install --production")),
    ).not.toContain("--filter=");
  });

  test("generated runtime guard detects native packages inside Bun's store", () => {
    const files = deployFiles("boundary-app", "docker", "bun", {
      mode: "monorepo",
      database: "postgres",
      framework: "nextjs",
      apps: ["web", "mobile", "desktop"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    const temp = mkdtempSync(join(tmpdir(), "ghostinit-web-runtime-boundary-"));
    const script = join(temp, ...DEPLOY_WEB_RUNTIME_GUARD_PATH.split("/"));
    try {
      mkdirSync(dirname(script), { recursive: true });
      writeFileSync(script, content(files, DEPLOY_WEB_RUNTIME_GUARD_PATH));
      writeInstalledPackage(temp, "next@16.2.10", "next");
      const accepted = runBun(script, temp);
      expect(accepted.status, accepted.stderr).toBe(0);
      expect(accepted.stderr).toBe("");

      writeInstalledPackage(temp, "expo@57.0.16", "expo", "apps/web");
      writeInstalledPackage(temp, "@electron+get@3.1.0", "@electron/get");
      writeInstalledPackage(temp, "uniwind@1.11.0", "uniwind");
      const rejected = runBun(script, temp);
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain(
        "Web runtime dependency boundary contains native-only packages: @electron/get, expo, uniwind",
      );
    } finally {
      rmSync(temp, { force: true, recursive: true });
    }
  });

  test("generated runtime guard accepts a workspace-declared server plugin and still rejects native runtimes", () => {
    const files = deployFiles("boundary-plugin", "docker", "bun", {
      mode: "monorepo",
      database: "postgres",
      framework: "nextjs",
      apps: ["web", "mobile", "desktop"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    const temp = mkdtempSync(join(tmpdir(), "ghostinit-web-runtime-allowance-"));
    const script = join(temp, ...DEPLOY_WEB_RUNTIME_GUARD_PATH.split("/"));
    try {
      mkdirSync(dirname(script), { recursive: true });
      writeFileSync(script, content(files, DEPLOY_WEB_RUNTIME_GUARD_PATH));
      // @better-auth/expo reaches the web closure through @repo/auth when a
      // mobile client shares the workspace, but it is a server-capable Better
      // Auth plugin, not a native runtime.
      writeInstalledPackage(temp, "@better-auth+expo@1.7.28", "@better-auth/expo");

      const stray = runBun(script, temp);
      expect(stray.status).toBe(1);
      expect(stray.stderr).toContain(
        "native-oriented packages with no workspace declaration: @better-auth/expo",
      );

      mkdirSync(join(temp, "packages", "auth"), { recursive: true });
      writeFileSync(
        join(temp, "packages", "auth", "package.json"),
        `${JSON.stringify({ name: "@repo/auth", dependencies: { "@better-auth/expo": "^1.7.28" } })}\n`,
      );
      const accepted = runBun(script, temp);
      expect(accepted.status, accepted.stderr).toBe(0);

      writeInstalledPackage(temp, "expo@57.0.16", "expo", "apps/web");
      const rejected = runBun(script, temp);
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain("native-only packages: expo");
    } finally {
      rmSync(temp, { force: true, recursive: true });
    }
  });

  test("ships a secret-free health probe and an effective Compose stop grace", () => {
    const files = deployFiles("healthy-app", "docker", "bun", {
      mode: "monorepo",
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: true,
      storage: false,
    });
    const dockerfile = content(files, "Dockerfile");
    const compose = Bun.YAML.parse(content(files, "compose.production.yml")) as {
      services: {
        app: {
          build: { secrets: string[]; args: Record<string, string> };
          env_file: string[];
          environment: { STORAGE_DRIVER: string; POSTGRES_HOST: string };
          extra_hosts: string[];
          stop_grace_period: string;
        };
      };
      secrets: { ghostinit_env: { file: string } };
    };

    expect(dockerfile).toContain(
      "HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3",
    );
    expect(dockerfile).toContain("fetch('http://127.0.0.1:3000/api/health')");
    expect(dockerfile).not.toContain("Authorization");
    expect(dockerfile).toContain("STOPSIGNAL SIGTERM");
    expect(dockerfile).toContain("does not extend Docker's 10-second default");
    expect(compose.services.app.stop_grace_period).toBe("30s");
    expect(compose.services.app.build.secrets).toEqual(["ghostinit_env"]);
    expect(compose.services.app.build.args.GHOSTINIT_BUILD_CONFIG_DIGEST).toBe(
      "${GHOSTINIT_BUILD_CONFIG_DIGEST:-unset}",
    );
    expect(compose.services.app.env_file).toEqual([".env.local"]);
    expect(compose.services.app.environment.STORAGE_DRIVER).toBe("s3");
    // The app container runs alone; .env.local's localhost must not win.
    expect(compose.services.app.environment.POSTGRES_HOST).toBe(
      "${POSTGRES_HOST_CONTAINER:-host.docker.internal}",
    );
    expect(compose.services.app.extra_hosts).toEqual(["host.docker.internal:host-gateway"]);
    expect(compose.secrets.ghostinit_env.file).toBe(".env.local");
    expect(content(files, "docs/DOCKER_DEPLOYMENT.md")).toContain("docker stop --time 30");
    expect(content(files, "docs/DOCKER_DEPLOYMENT.md")).toContain("bun run db:migrate");
    const dockerGuide = content(files, "docs/DOCKER_DEPLOYMENT.md");
    expect(dockerGuide).toContain("docker compose --env-file .env.local up -d postgres");
    expect(dockerGuide).toContain("### Linux engines");
    expect(dockerGuide).toContain("POSTGRES_BIND_ADDRESS=0.0.0.0");
    expect(dockerGuide).toContain("POSTGRES_HOST_CONTAINER");
    // .env.local must not silently replace the image's S3 default, and the
    // explicit local-storage opt-in needs a persistent uploads volume.
    expect(dockerGuide).toContain("-e STORAGE_DRIVER=s3");
    expect(dockerGuide).toContain(
      "-e STORAGE_DRIVER=local -v healthy-app_uploads:/app/data/uploads",
    );
    expect(dockerGuide).toContain("Verification boundary");
  });

  test("publishes migration, cache-busting, and Harness port contracts", () => {
    const postgres = deployFiles("contract-app", "fly", "bun", {
      mode: "single",
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
      pdf: true,
      agent: true,
    });
    const dockerfile = content(postgres, "Dockerfile");
    const fly = content(postgres, "fly.toml");
    const flyGuide = content(postgres, "docs/FLY_DEPLOYMENT.md");

    expect(dockerfile).toContain("ARG GHOSTINIT_BUILD_CONFIG_DIGEST=unset");
    expect(dockerfile).toContain(
      'echo "Build configuration digest: ${GHOSTINIT_BUILD_CONFIG_DIGEST:-unset}"',
    );
    expect(flyGuide).toContain("bun run db:migrate");
    expect(flyGuide).toContain("cannot run as a Fly `release_command`");
    expect(flyGuide).toContain("GHOSTINIT_BUILD_CONFIG_DIGEST");
    expect(flyGuide).toContain("fly scale count app=1");
    // Runtime secrets the application validates at startup, not just build ones.
    expect(flyGuide).toContain("fly secrets set BETTER_AUTH_SECRET=");
    expect(flyGuide).toContain("fly secrets set BETTER_AUTH_URL=");
    expect(flyGuide).toContain("fly secrets set SITE_URL=");
    expect(flyGuide).toContain("NEXT_PUBLIC_APP_URL");
    expect(flyGuide).toContain("TRUSTED_PROXY=true");
    expect(flyGuide).toContain("HARNESS_INTERNAL_AUTH_SECRET");
    // Fly mounts fresh volumes as root while the image runs as 1000:1000.
    expect(flyGuide).toContain("chown -R 1000:1000");
    // Fly never creates the app or its volumes from a deploy.
    expect(flyGuide).toContain("fly apps create contract-app");
    expect(flyGuide).toContain("fly volumes create harness_workflow_data --region iad --size 1");
    expect(flyGuide).toContain("Verification boundary");
    expect(fly).toContain(
      `EVE_NEXT_PRODUCTION_PORT = "${ENV_PLACEHOLDERS.EVE_NEXT_PRODUCTION_PORT}"`,
    );
    expect(dockerfile).toContain(
      `ENV EVE_NEXT_PRODUCTION_PORT=${ENV_PLACEHOLDERS.EVE_NEXT_PRODUCTION_PORT}`,
    );

    const convex = deployFiles("contract-convex", "docker", "bun", {
      mode: "monorepo",
      database: "convex",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    const dockerGuide = content(convex, "docs/DOCKER_DEPLOYMENT.md");
    expect(dockerGuide).not.toContain("bun run db:migrate");
    const convexCompose = Bun.YAML.parse(content(convex, "compose.production.yml")) as {
      services: { app: { environment: Record<string, string>; extra_hosts?: string[] } };
    };
    expect(convexCompose.services.app.environment.POSTGRES_HOST).toBeUndefined();
    expect(convexCompose.services.app.extra_hosts).toBeUndefined();
    // Convex is a separate backend for containers too, like the Vercel guide.
    expect(dockerGuide).toContain("Convex backend");
    expect(dockerGuide).toContain("bun run convex:deploy");
    expect(dockerGuide).toContain("bunx convex env set --prod NAME VALUE");
    const flyConvex = deployFiles("contract-convex", "fly", "bun", {
      mode: "monorepo",
      database: "convex",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    expect(content(flyConvex, "docs/FLY_DEPLOYMENT.md")).toContain("Convex backend");
  });

  test("uses a reusable named Harness volume instead of an anonymous image volume", () => {
    const files = deployFiles("harness-app", "docker", "bun", {
      mode: "single",
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
      agent: true,
    });
    const compose = Bun.YAML.parse(content(files, "compose.production.yml")) as {
      services: { app: { volumes: string[] } };
      volumes: { harness_workflow_data: { name: string } };
    };

    expect(content(files, "Dockerfile")).not.toContain("VOLUME [");
    expect(compose.services.app.volumes).toEqual([
      "harness_workflow_data:/app/.eve/.workflow-data",
    ]);
    expect(compose.volumes.harness_workflow_data.name).toBe(
      "${COMPOSE_PROJECT_NAME:-harness-app}_harness_workflow_data",
    );
    const guide = content(files, "docs/DOCKER_DEPLOYMENT.md");
    expect(guide).toContain(
      "--mount type=volume,src=harness-app_harness_workflow_data,dst=/app/.eve/.workflow-data",
    );
    expect(guide).toContain("never use `down -v`");
  });

  test("aligns Fly health gating and graceful termination", () => {
    const files = deployFiles("fly-health", "fly", "bun", {
      mode: "monorepo",
      database: "postgres",
      framework: "nextjs",
      apps: ["web"],
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
    });
    const fly = Bun.TOML.parse(content(files, "fly.toml")) as {
      kill_signal: string;
      kill_timeout: string;
      http_service: { checks: Array<Record<string, string>> };
    };

    expect(fly.kill_signal).toBe("SIGTERM");
    expect(fly.kill_timeout).toBe("30s");
    expect(fly.http_service.checks).toEqual([
      {
        grace_period: "30s",
        interval: "30s",
        method: "GET",
        path: "/api/health",
        protocol: "http",
        timeout: "5s",
      },
    ]);
    expect(content(files, "docs/FLY_DEPLOYMENT.md")).toContain("ghostinit_env_b64");
    expect(content(files, "docs/FLY_DEPLOYMENT.md")).toContain("fly secrets set DATABASE_URL=");
  });

  test("Vercel guide configures runtime env, migrations, and the Agent function runtime", () => {
    const base = {
      mode: "monorepo" as const,
      framework: "nextjs" as const,
      apps: ["web"] as const,
      api: true,
      messaging: false,
      jobs: false,
      storage: false,
      auth: true,
    };
    const postgres = deployFiles("vercel-env", "vercel", "bun", {
      ...base,
      database: "postgres",
    });
    const postgresGuide = content(postgres, "docs/VERCEL_DEPLOYMENT.md");
    expect(postgresGuide).toContain("Runtime environment");
    expect(postgresGuide).toContain("DATABASE_URL");
    expect(postgresGuide).toContain("POSTGRES_PASSWORD");
    expect(postgresGuide).toContain("BETTER_AUTH_SECRET");
    expect(postgresGuide).toContain("TRUSTED_PROXY=true");
    expect(postgresGuide).toContain("Migrations before the first deploy");
    expect(postgresGuide).toContain("bun run db:migrate");
    expect(postgresGuide).toContain("manages its patch version automatically");

    const capabilities = deployFiles("vercel-capabilities", "vercel", "bun", {
      ...base,
      database: "postgres",
      notifications: true,
      cache: true,
    });
    const capabilitiesGuide = content(capabilities, "docs/VERCEL_DEPLOYMENT.md");
    expect(capabilitiesGuide).toContain("NOTIFICATION_TOKEN_ENCRYPTION_KEY");
    expect(capabilitiesGuide).toContain("UPSTASH_REDIS_REST_URL");
    expect(capabilitiesGuide).toContain("UPSTASH_REDIS_REST_TOKEN");

    const convex = deployFiles("vercel-convex", "vercel", "bun", {
      ...base,
      database: "convex",
    });
    const convexGuide = content(convex, "docs/VERCEL_DEPLOYMENT.md");
    expect(convexGuide).toContain("CONVEX_URL");
    expect(convexGuide).toContain("CONVEX_DEPLOY_KEY");
    expect(convexGuide).toContain("convex:deploy");
    expect(convexGuide).not.toContain("bun run db:migrate");

    for (const mode of ["monorepo", "single"] as const) {
      const agent = deployFiles("vercel-agent", "vercel", "bun", {
        ...base,
        mode,
        agent: true,
        database: "postgres",
      });
      const agentConfig = JSON.parse(
        content(agent, mode === "monorepo" ? "apps/web/vercel.json" : "vercel.json"),
      ) as { bunVersion?: string };
      expect(agentConfig.bunVersion, mode).toBeUndefined();
      const agentGuide = content(agent, "docs/VERCEL_DEPLOYMENT.md");
      expect(agentGuide, mode).toContain("engines.node");
      expect(agentGuide, mode).toContain("omits `bunVersion`");
      expect(agentGuide, mode).toContain("major line");
      expect(agentGuide, mode).toContain("Agent backend");
      expect(agentGuide, mode).toContain("HARNESS_INTERNAL_AUTH_SECRET");
      expect(agentGuide, mode).toContain("Vercel OIDC");
      expect(
        agent.some(({ path }) => path === "scripts/start-production.mjs"),
        mode,
      ).toBe(true);
    }

    // The TanStack monorepo web manifest declares no Node engine, so the Bun
    // function runtime stays advertised there.
    const tanstackAgent = deployFiles("vercel-agent-tanstack", "vercel", "bun", {
      ...base,
      framework: "tanstack-start",
      agent: true,
      database: "postgres",
    });
    const tanstackConfig = JSON.parse(content(tanstackAgent, "apps/web/vercel.json")) as {
      bunVersion?: string;
    };
    expect(tanstackConfig.bunVersion).toBe("1.4.x");
    const tanstackGuide = content(tanstackAgent, "docs/VERCEL_DEPLOYMENT.md");
    expect(tanstackGuide).toContain("second Vercel project");
    expect(tanstackGuide).toContain("EVE_NEXT_PRODUCTION_ORIGIN");

    // In single mode the web app and the Harness share the root vercel.json,
    // which overrides project settings, so a second project cannot choose a
    // different build command on the same Root Directory.
    const tanstackSingleAgent = deployFiles("vercel-agent-tanstack", "vercel", "bun", {
      ...base,
      mode: "single",
      framework: "tanstack-start",
      agent: true,
      database: "postgres",
    });
    const tanstackSingleGuide = content(tanstackSingleAgent, "docs/VERCEL_DEPLOYMENT.md");
    expect(tanstackSingleGuide).toContain("precedence over project settings");
    expect(tanstackSingleGuide).toContain("eve deploy");
  });

  test("Vercel deployment builds opt out of shared Turbo caches", () => {
    const script = content(
      deployFiles("vercel-cache", "vercel", "bun", {
        mode: "monorepo",
        database: "postgres",
        framework: "nextjs",
        apps: ["web"],
        messaging: false,
        jobs: false,
        storage: false,
      }),
      "scripts/build-deployment.mjs",
    );
    const invocations: string[][] = [];
    const executable = script.replace(
      /^import \{ spawnSync \} from "node:child_process";\r?\n/,
      "",
    );
    new Function("spawnSync", "Bun", "process", executable)(
      (_executable: string, args: string[]) => {
        invocations.push(args);
        return { status: 0 };
      },
      { version: runtime.bun },
      {
        cwd: () => "/workspace",
        env: { VERCEL: "1" },
        execPath: "/bin/bun",
        exit(code: number) {
          throw new Error(`unexpected exit ${code}`);
        },
      },
    );
    expect(invocations).toEqual([
      ["x", "--no-install", "turbo", "run", "build", "--env-mode=loose", "--filter=web..."],
    ]);
  });

  for (const mode of ["monorepo", "single"] as const) {
    for (const framework of ["nextjs", "tanstack-start"] as const) {
      for (const deploy of ["docker", "fly"] as const) {
        test(`${mode}/${framework}/${deploy} emits health even when the API addon is off`, () => {
          const files = generateProjectFiles(frontendConfig(mode, framework, deploy), {
            dryRun: true,
          });
          const root = mode === "single" ? "" : "apps/web/";
          const healthPath =
            framework === "nextjs"
              ? `${root}src/app/api/health/route.ts`
              : `${root}src/routes/api/health.ts`;
          expect(files.filter(({ path }) => path === healthPath)).toHaveLength(1);
          expect(content(files, healthPath)).toContain("status");
        });
      }
    }
  }
});
