import { file, type TemplateFile } from "../shared.js";
import { generatedGitignoreContent } from "../gitignore.js";
import { DEPENDENCY_SECURITY_RUNTIME_PATH } from "../../domain/dependency-security/artifacts.js";
import { dependencySecurityReadmeLines } from "../shared/dependency-security-docs.js";
import * as v from "../versions.js";

export function rootTsConfig(): TemplateFile {
  return file(
    "tsconfig.json",
    JSON.stringify(
      {
        extends: "./packages/typescript-config/base.json",
        compilerOptions: {
          noEmit: true,
          incremental: true,
          composite: false,
          paths: {
            "@/*": ["./src/*"],
            "@repo/services/application": ["./packages/services/src/application/index.ts"],
            "@repo/*": ["./packages/*/src", "./tooling/*/src"],
            "@repo/config": ["./packages/config/src/index.ts"],
            "@repo/config/server": ["./packages/config/src/server.ts"],
            "@repo/config/desktop-main": ["./packages/config/src/desktop-main.ts"],
            "@repo/config/next": ["./packages/config/src/next.ts"],
            "@repo/config/vite": ["./packages/config/src/vite.ts"],
            "@repo/config/expo": ["./packages/config/src/expo.ts"],
          },
        },
        exclude: [
          "node_modules",
          "dist",
          ".next",
          ".output",
          ".turbo",
          "apps/*/dist",
          "apps/*/.next",
          "packages/*/dist",
        ],
        references: [
          { path: "packages/config" },
          { path: "packages/kernel" },
          { path: "packages/contracts" },
          { path: "packages/observability" },
          { path: "packages/database" },
          { path: "packages/auth" },
          { path: "packages/billing" },
          { path: "packages/api" },
          { path: "packages/modules" },
          { path: "packages/services" },
          { path: "packages/ui" },
          { path: "apps/web" },
          { path: "apps/mobile" },
          { path: "apps/desktop" },
        ],
      },
      null,
      2,
    ) + "\n",
  );
}
/**
 * Self-contained lint/format config.
 *
 * These previously did `extends: ["./tooling/oxlint.json"]` (and the oxfmt
 * equivalent), but no such file was ever emitted — so `bun run lint` failed in
 * every generated project with "invalid config file ... NotFound" for every
 * package. There is no shared tooling config package in the output, so inline it.
 */
export function oxlintConfig(): TemplateFile {
  return file(
    ".oxlintrc.json",
    JSON.stringify(
      {
        $schema: "./node_modules/oxlint/configuration_schema.json",
        plugins: ["typescript", "unicorn", "oxc"],
        categories: { correctness: "error" },
        env: { builtin: true },
        ignorePatterns: [
          "/" + DEPENDENCY_SECURITY_RUNTIME_PATH,
          "node_modules",
          "dist",
          ".next",
          ".output",
          ".turbo",
          ".vercel",
          "convex/_generated",
          "**/routeTree.gen.ts",
          "*.d.ts",
        ],
      },
      null,
      2,
    ) + "\n",
  );
}
export function oxlintIgnore(): TemplateFile {
  return file(".oxlintignore", `node_modules\ndist\n.next\n.output\n.turbo\n`);
}
export function oxfmtConfig(): TemplateFile {
  return file(
    ".oxfmtrc.json",
    JSON.stringify(
      {
        ignorePatterns: [
          "/" + DEPENDENCY_SECURITY_RUNTIME_PATH,
          "node_modules",
          "dist",
          ".next",
          ".output",
          ".turbo",
          "convex/_generated",
          "**/routeTree.gen.ts",
        ],
      },
      null,
      2,
    ) + "\n",
  );
}
export function dockerCompose(): TemplateFile {
  return file(
    "docker-compose.yml",
    `version: "3.8"
# Supply interpolation values without injecting the complete application environment:
# docker compose --env-file .env.local up -d
services:
  postgres:
    image: ${v.postgresDocker.image}
    restart: unless-stopped
    stop_grace_period: 30s
    environment:
      POSTGRES_USER: "\${POSTGRES_USER:?POSTGRES_USER is required}"
      POSTGRES_PASSWORD: "\${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
      POSTGRES_DB: "\${POSTGRES_DB:?POSTGRES_DB is required}"
    ports:
      # Loopback only by default. On Linux, host.docker.internal resolves to the
      # daemon's host-gateway address, which cannot reach a loopback-only bind;
      # set POSTGRES_BIND_ADDRESS to that gateway when the app runs in a container.
      - "\${POSTGRES_BIND_ADDRESS:-127.0.0.1}:\${POSTGRES_PORT:-5432}:5432"
    volumes:
      # Postgres 18 stores versioned data below /var/lib/postgresql/18/docker.
      # Mount the parent so upgrades retain the image-managed directory layout.
      - postgres_data:/var/lib/postgresql
volumes:
  postgres_data:
`,
  );
}
export function gitignore(): TemplateFile {
  return file(".gitignore", generatedGitignoreContent());
}
export function readme(projectName: string, runtime: string): TemplateFile {
  return file(
    "README.md",
    `# ${projectName}
Generated with ghostinit. Runtime: ${runtime}

Dependency installs reject package versions published less than ${v.supplyChain.minimumReleaseAgeSeconds} seconds ago. The generated \`bunfig.toml\` applies the same policy; its exclusion list stays empty unless an exact reviewed \`package@version\` exception with an expiry is required.

For a committed clone, run \`bun run install:verified\`. For fresh output created
with \`--no-install\`, run \`bun run install:bootstrap\` once to resolve without
lifecycle scripts, attest the public-registry lock, and then install frozen.

${dependencySecurityReadmeLines().join("\n")}
`,
  );
}
export function githubWorkflow(
  runtime: string,
  deploy: string = "none",
  profile?: {
    database?: string;
    framework?: string;
    auth?: boolean;
    notifications?: boolean;
    cache?: boolean;
    apps?: readonly string[];
    messaging?: boolean;
    agent?: boolean;
  },
): TemplateFile {
  void runtime;
  const workflowFramework = profile?.framework ?? "nextjs";
  const workflowDatabase = profile?.database ?? "none";
  const workflowAuth = profile?.auth === true;
  const workflowApps = new Set(profile?.apps ?? ["web"]);
  const siteUrl = "https://ghostinit-ci.example.test";
  const convexUrl = "https://fixture-worker.convex.cloud";
  const websocketUrl = "wss://ghostinit-ci.example.test/api/realtime";
  // The generated workflow never receives deployment secrets. These synthetic
  // values exist only so `bun run build` exercises real compilation: auth and
  // database modules validate their environment at import, packaged Electron
  // requires an HTTPS API origin, and TanStack's exact Convex CSP needs a URL.
  // Every value is public or an obvious non-production placeholder.
  const buildEnvironment = new Map<string, string>([["SITE_URL", siteUrl]]);
  buildEnvironment.set(
    workflowFramework === "tanstack-start" ? "VITE_APP_URL" : "NEXT_PUBLIC_APP_URL",
    siteUrl,
  );
  if (workflowDatabase === "postgres") {
    buildEnvironment.set(
      "DATABASE_URL",
      "postgresql://ghostinit:ghostinit@127.0.0.1:5432/ghostinit",
    );
  }
  if (workflowDatabase === "convex") {
    // The Worker wrapper selects a local deployment explicitly; ordinary builds
    // must not inherit a selector that could reach a remote deployment.
    if (deploy === "cloudflare") buildEnvironment.set("CONVEX_DEPLOYMENT", "dev:fixture-worker");
    buildEnvironment.set("CONVEX_URL", convexUrl);
    buildEnvironment.set("CONVEX_SITE_URL", "https://fixture-worker.convex.site");
    buildEnvironment.set(
      workflowFramework === "tanstack-start" ? "VITE_CONVEX_URL" : "NEXT_PUBLIC_CONVEX_URL",
      convexUrl,
    );
  }
  if (workflowAuth) {
    buildEnvironment.set(
      "BETTER_AUTH_SECRET",
      "ghostinit-ci-only-not-a-production-secret-${{ github.run_id }}-${{ github.run_attempt }}",
    );
    buildEnvironment.set("BETTER_AUTH_URL", siteUrl);
    // A non-local auth origin refuses to initialize without an explicit
    // trusted-proxy policy. CI has no proxy, but the build only needs the
    // module graph to initialize; runtime deployments set their real value.
    buildEnvironment.set("TRUSTED_PROXY", "true");
  }
  if (profile?.notifications === true) {
    buildEnvironment.set(
      "NOTIFICATION_TOKEN_ENCRYPTION_KEY",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    );
  }
  if (profile?.cache === true) {
    buildEnvironment.set("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    buildEnvironment.set(
      "UPSTASH_REDIS_REST_TOKEN",
      "ghostinit-ci-only-${{ github.run_id }}-${{ github.run_attempt }}",
    );
  }
  if (profile?.agent === true) {
    buildEnvironment.set(
      "HARNESS_INTERNAL_AUTH_SECRET",
      "ghostinit-ci-only-harness-internal-auth-secret-${{ github.run_id }}",
    );
  }
  if (workflowApps.has("mobile")) {
    buildEnvironment.set("EXPO_PUBLIC_APP_URL", siteUrl);
    buildEnvironment.set("EXPO_PUBLIC_API_URL", siteUrl);
    if (workflowDatabase === "convex") {
      buildEnvironment.set("EXPO_PUBLIC_CONVEX_URL", convexUrl);
    }
    if (profile?.messaging === true) {
      buildEnvironment.set("EXPO_PUBLIC_WS_URL", websocketUrl);
    }
  }
  if (workflowApps.has("desktop")) {
    buildEnvironment.set("DESKTOP_API_URL", siteUrl);
    buildEnvironment.set("VITE_APP_URL", siteUrl);
    buildEnvironment.set("VITE_API_URL", siteUrl);
    if (workflowDatabase === "convex") buildEnvironment.set("VITE_CONVEX_URL", convexUrl);
    if (profile?.messaging === true) buildEnvironment.set("VITE_WS_URL", websocketUrl);
  }
  // JSON.stringify keeps every value a YAML string: an unquoted `true` would
  // otherwise parse as a boolean instead of the environment value "true".
  const buildStepEnvironment = [...buildEnvironment]
    .map(([key, value]) => `          ${key}: ${JSON.stringify(value)}`)
    .join("\n");
  const buildStepName =
    deploy === "cloudflare"
      ? "Build every app through the secret-scanned Worker path"
      : "Build generated project";
  return file(
    ".github/workflows/ci.yml",
    `name: CI
on: [push, pull_request]

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
        with:
          persist-credentials: false
      - uses: oven-sh/setup-bun@735343b667d3e6f658f44d0eca948eb6282f2b76 # v2.0.2
        with:
          bun-version: ${v.runtime.bun}
      - name: Verify committed lock trust, integrity, and release age
        run: bun run audit:lock
      - name: Install frozen dependencies
        run: bun install --frozen-lockfile
      - name: Audit dependencies for high-severity vulnerabilities
        run: bun run audit:dependencies
      - name: Check repository whitespace
        run: |
          empty_tree="$(git hash-object -t tree /dev/null)"
          git diff --check "$empty_tree" HEAD
      - name: Check formatting
        run: bun run format:check
      - name: Run blocking lint, boundary, and security checks
        run: bun run lint:all
      - name: Run generated project tests
        run: bun run test
      - name: ${buildStepName}
        run: bun run build
        env:
          # Synthetic, non-secret CI values only. Real deployment secrets are
          # configured per target (Vercel/Fly/Workers) and never committed.
${buildStepEnvironment}
      - name: Run pinned architecture checker
        shell: bash
        run: |
          report="$RUNNER_TEMP/ghostinit-architecture-check.json"
          bunx --bun ghostinit@${v.ghostinitVersion} check --json > "$report"
          REPORT_PATH="$report" bun -e '
            const reportPath = process.env.REPORT_PATH;
            if (!reportPath) throw new Error("architecture report path is missing");
            const payload = JSON.parse(await Bun.file(reportPath).text());
            if (
              payload.$schema !== "https://ghostinit.dev/schemas/json-envelope.schema.json" ||
              payload.schemaVersion !== 2 ||
              payload.success !== true ||
              payload.exitCode !== 0 ||
              payload.meta?.command !== "check" ||
              payload.data?.summary?.blockers !== 0 ||
              payload.data?.summary?.highs !== 0 ||
              !Array.isArray(payload.data?.findings) ||
              payload.data.findings.some(
                (finding) => finding?.severity === "HIGH" || finding?.severity === "BLOCKER"
              )
            ) {
              throw new Error("architecture check returned a failing JSON envelope");
            }
          '
      - name: Verify checks leave no tracked changes
        run: |
          git diff --check
          git diff --exit-code
`,
  );
}
