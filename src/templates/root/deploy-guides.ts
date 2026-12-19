// @allow-long 536: Docker/Fly/Vercel guides share one emitted deployment contract; splitting them would scatter the cross-target invariants
import * as v from "../versions.js";

export const DEPLOY_STOP_GRACE_SECONDS = 30;
export const DEPLOY_HEALTH_PATH = "/api/health";
export const DEPLOY_LOCKFILE_GUARD_PATH = "scripts/require-bun-lock.mjs";

export function deploymentLockfileGuardContent(expectedBunVersion: string): string {
  const guidance = `Deployment requires a verified regular root bun.lock; run bun run install:bootstrap using Bun ${expectedBunVersion} in fresh --no-install output before Vercel, Docker, Fly, or Cloudflare.`;
  return `import { lstatSync } from "node:fs";
import { resolve } from "node:path";

const EXPECTED_BUN_VERSION = ${JSON.stringify(expectedBunVersion)};
const GUIDANCE = ${JSON.stringify(guidance)};
const lockfilePath = resolve(process.cwd(), "bun.lock");

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (typeof Bun === "undefined" || Bun.version !== EXPECTED_BUN_VERSION) {
  fail(
    "Deployment lock verification requires Bun " + EXPECTED_BUN_VERSION +
      "; received " + (typeof Bun === "undefined" ? "a non-Bun runtime" : "Bun " + Bun.version),
  );
}

let lockfile;
try {
  lockfile = lstatSync(lockfilePath);
} catch (error) {
  if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
    fail(GUIDANCE);
  }
  throw error;
}

if (!lockfile.isFile() || lockfile.isSymbolicLink()) fail(GUIDANCE);
`;
}

function dockerName(projectName: string): string {
  return projectName.replace(/[^a-z0-9_.-]/gi, "-").toLowerCase();
}

/**
 * Build with runtime configuration supplied as an ephemeral BuildKit secret.
 * Neither the raw file nor its base64 Fly representation is committed to a
 * layer. Requiring one of the two prevents a build from silently compiling
 * with missing or invented production configuration.
 */
export function dockerBuildInstruction(buildCommand = "run build"): string {
  // BuildKit does not include secret contents in the layer cache key. The
  // Dockerfile declares GHOSTINIT_BUILD_CONFIG_DIGEST and this reference makes
  // its value part of the cache key, so callers can force a fresh build layer.
  return `RUN --mount=type=secret,id=ghostinit_env,required=false \\
    --mount=type=secret,id=ghostinit_env_b64,required=false \\
    set -eu; \\
    echo "Build configuration digest: \${GHOSTINIT_BUILD_CONFIG_DIGEST:-unset}" >&2; \\
    build_env=/tmp/ghostinit-build.env; \\
    trap 'rm -f "$build_env"' EXIT; \\
    if [ -s /run/secrets/ghostinit_env ]; then \\
      bun --env-file=/run/secrets/ghostinit_env ${buildCommand}; \\
    elif [ -s /run/secrets/ghostinit_env_b64 ]; then \\
      bun -e 'await Bun.write(process.argv[1], Buffer.from(await Bun.file(process.argv[2]).text(), "base64"))' "$build_env" /run/secrets/ghostinit_env_b64; \\
      bun --env-file="$build_env" ${buildCommand}; \\
    else \\
      echo "Build secret ghostinit_env (or ghostinit_env_b64 on Fly) is required" >&2; \\
      exit 1; \\
    fi`;
}

export function dockerHealthcheckInstruction(): string {
  return `HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["bun", "-e", "const response = await fetch('http://127.0.0.1:3000${DEPLOY_HEALTH_PATH}'); if (!response.ok) process.exit(1)"]`;
}

export function productionComposeContent(
  projectName: string,
  harnessWorkflowPath?: string,
  database: "postgres" | "convex" | "none" = "postgres",
): string {
  const name = dockerName(projectName);
  const appVolume = harnessWorkflowPath
    ? `    volumes:\n      - harness_workflow_data:${harnessWorkflowPath}\n`
    : "";
  const topLevelVolume = harnessWorkflowPath
    ? `volumes:\n  harness_workflow_data:\n    # Stable across container replacement; do not remove it with compose down -v.\n    name: "\${COMPOSE_PROJECT_NAME:-${name}}_harness_workflow_data"\n`
    : "";
  const databaseEnvironment =
    database === "postgres"
      ? `      # The app container runs alone and .env.local targets a database on the
      # host. Inside the container, localhost would point at the app itself.
      # POSTGRES_HOST_CONTAINER is an explicit escape hatch for a deliberate
      # managed host; DATABASE_URL, when set, takes precedence over POSTGRES_*
      # and must already name a host reachable from inside the container.
      POSTGRES_HOST: \${POSTGRES_HOST_CONTAINER:-host.docker.internal}
`
      : "";
  const hostGateway =
    database === "postgres"
      ? `    # Maps host.docker.internal on Linux engines as well as Docker Desktop.
    extra_hosts:
      - "host.docker.internal:host-gateway"
`
      : "";
  return `# Production application Compose file.${
    database === "postgres"
      ? " The development Postgres service remains in docker-compose.yml."
      : ""
  }
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
      args:
        # BuildKit does not key the build layer on secret contents; change this
        # digest (or rebuild without cache) after editing .env.local.
        GHOSTINIT_BUILD_CONFIG_DIGEST: \${GHOSTINIT_BUILD_CONFIG_DIGEST:-unset}
      secrets:
        - ghostinit_env
    restart: unless-stopped
    env_file:
      - .env.local
    environment:
      # Match the image's fail-closed production default even when development
      # .env.local contains STORAGE_DRIVER=local.
      STORAGE_DRIVER: s3
${databaseEnvironment}${hostGateway}    ports:
      - "\${APP_BIND_ADDRESS:-127.0.0.1}:\${APP_PORT:-3000}:3000"
    # The generated supervisor reserves 20s for SIGTERM and 5s before escalation.
    stop_grace_period: ${DEPLOY_STOP_GRACE_SECONDS}s
${appVolume}secrets:
  ghostinit_env:
    # BuildKit mounts this ephemerally for validation/build; it is never copied.
    file: .env.local
${topLevelVolume}`;
}

export function dockerDeploymentGuideContent(
  projectName: string,
  expectedBunVersion: string,
  harnessWorkflowPath?: string,
  singleReplica = false,
  database: "postgres" | "convex" | "none" = "postgres",
  auth = true,
): string {
  const name = dockerName(projectName);
  const composeVolume = harnessWorkflowPath
    ? `\nThe Compose file mounts the stable named volume \`${name}_harness_workflow_data\` at \`${harnessWorkflowPath}\`. \`docker compose down\` preserves it; never use \`down -v\` unless deleting Workflow state is intentional.\n`
    : "";
  const standaloneVolume = harnessWorkflowPath
    ? ` \\\n  --mount type=volume,src=${name}_harness_workflow_data,dst=${harnessWorkflowPath}`
    : "";
  const standaloneDatabaseFlags =
    database === "postgres"
      ? " --add-host host.docker.internal:host-gateway -e POSTGRES_HOST=host.docker.internal"
      : "";
  const replicaRule = singleReplica
    ? "\nThis profile uses process-local admission or Workflow state. Run exactly one application replica until a shared transactional adapter is configured.\n"
    : "";
  const databaseSections =
    database === "postgres"
      ? `
## Database

Compose starts only the application; it never starts Postgres. Start the
development database (or point at a managed one) before the app:

\`\`\`bash
docker compose --env-file .env.local up -d postgres
\`\`\`

\`docker-compose.yml\` requires \`POSTGRES_USER\`, \`POSTGRES_PASSWORD\`, and
\`POSTGRES_DB\`; Compose only auto-loads a file named \`.env\`, so pass
\`.env.local\` explicitly as above (the same file is the build secret and the
runtime \`env_file\`).

\`.env.local\` normally targets \`localhost\`, which inside the app container is
the app itself. The production Compose service and the standalone command
therefore override \`POSTGRES_HOST\` with \`host.docker.internal\` (adding a Linux
host-gateway entry) so the host database is reachable. If \`.env.local\` sets
\`DATABASE_URL\`, that value wins over \`POSTGRES_*\`: point it at a host reachable
from inside the container, never \`localhost\` unless the database shares the
container.

The Compose \`environment\` block intentionally wins over \`env_file\`. If
\`.env.local\` deliberately names a managed host through \`POSTGRES_*\`, set
\`DATABASE_URL\` instead (it takes precedence), or export
\`POSTGRES_HOST_CONTAINER=<host>\` for the Compose invocation.

### Linux engines

\`host.docker.internal\` is mapped through \`host-gateway\`, which on Linux is the
daemon's host-gateway address (the \`docker0\` gateway by default), not the host
loopback interface. The development database is published on \`127.0.0.1\` by
default, so a Linux app container cannot reach it. Publish it on the gateway
address before starting the app:

\`\`\`bash
POSTGRES_BIND_ADDRESS="$(
  docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}'
)" docker compose --env-file .env.local up -d postgres
\`\`\`

If the daemon configures a different \`--host-gateway-ip\`, use that address.
\`POSTGRES_BIND_ADDRESS=0.0.0.0\` also works but exposes the database on every
host interface; keep port 5432 closed on the firewall if you use it. Prefer a
managed database whenever one is available.

## Migrations

The image does not migrate the database. \`drizzle-kit\` is a development
dependency and is absent from the production install, so apply migrations
from a checkout (or CI) with development dependencies installed, against the
deployed database, before starting the new image:

\`\`\`bash
DATABASE_URL="postgresql://user:password@host:5432/database" bun run db:migrate
\`\`\`

Process environment values override \`--env-file=.env.local\`, so this command
cannot silently fall back to the local development database. Run
\`bun run db:generate\` first when the schema changed.
`
      : "";
  const convexSection =
    database === "convex"
      ? `
## Convex backend

The container runs the web application only; Convex functions and schema are
deployed separately. Push them and configure the Convex function environment
before starting the image:

\`\`\`bash
CONVEX_DEPLOY_KEY="<production deploy key>" bun run convex:deploy
bunx convex env set --prod NAME VALUE
\`\`\`

The Convex function environment is separate from the container's \`env_file\`.${
          auth
            ? " Generated auth functions need `BETTER_AUTH_SECRET`, `SITE_URL`, `BETTER_AUTH_URL`, and `CONVEX_SITE_URL` to match the web runtime."
            : ""
        } The container receives \`CONVEX_URL\`, \`CONVEX_SITE_URL\`, and the public Convex
URL variable (\`NEXT_PUBLIC_CONVEX_URL\` or \`VITE_CONVEX_URL\`) from \`.env.local\`
or the Compose \`env_file\`.
`
      : "";
  const cacheSection = `
## Rebuilding after .env.local changes

BuildKit does not include the contents of the \`ghostinit_env\` secret in the
layer cache key, so editing \`.env.local\` alone can reuse a stale build layer.
Pass a changed digest or rebuild that stage without cache:

\`\`\`bash
# Compose forwards GHOSTINIT_BUILD_CONFIG_DIGEST (default: unset).
GHOSTINIT_BUILD_CONFIG_DIGEST="$(sha256sum .env.local | cut -d' ' -f1)" docker compose -f compose.production.yml build

# Standalone builds can bypass the cache for the build stage instead.
docker build --no-cache-filter base --secret id=ghostinit_env,src=.env.local -t ${name} .
\`\`\`

On PowerShell, hash with
\`(Get-FileHash .env.local -Algorithm SHA256).Hash\`.
`;
  return `# Docker production contract

The image build requires BuildKit and mounts \`.env.local\` as the ephemeral
\`ghostinit_env\` build secret. The Dockerfile never copies \`.env*\` or
\`.dev.vars*\` into a layer. Runtime secrets are injected separately through
Compose \`env_file\`. Replace every required \`REPLACE_WITH_*\` value before
building; schema validation intentionally fails closed for selected providers
such as Redis.

The build also requires a regular root \`bun.lock\`. If this project was created
  with \`--no-install\`, run \`bun run install:bootstrap\` using Bun \`${expectedBunVersion}\` before
building. The Dockerfile checks this before its frozen install and rejects a
missing lock, directory, or symbolic link with corrective guidance.
Both container installs read the generated \`bunfig.toml\`, enforcing a
${v.supplyChain.minimumReleaseAgeSeconds}-second minimum package age with no unreviewed exclusions.

## Compose (recommended)

\`\`\`bash
docker compose --env-file .env.local -f compose.production.yml up -d --build
docker compose -f compose.production.yml ps
\`\`\`

The application service sets \`stop_grace_period: ${DEPLOY_STOP_GRACE_SECONDS}s\` and inherits the image health check at \`${DEPLOY_HEALTH_PATH}\`.
${composeVolume}${replicaRule}${databaseSections}${convexSection}${cacheSection}
## Standalone Docker

These commands work from PowerShell, cmd, bash, and zsh (enter the \`docker run\` command on one line where shell continuation differs):

\`\`\`bash
docker build --secret id=ghostinit_env,src=.env.local -t ${name} .
docker run -d --name ${name} --env-file .env.local -e STORAGE_DRIVER=s3${standaloneDatabaseFlags} -p 127.0.0.1:3000:3000${standaloneVolume} ${name}
docker inspect --format "{{json .State.Health}}" ${name}
docker stop --time ${DEPLOY_STOP_GRACE_SECONDS} ${name}
\`\`\`

\`-e STORAGE_DRIVER=s3\` deliberately wins over \`.env.local\`: the image is built
for S3/Tigris, and a development \`STORAGE_DRIVER=local\` would write uploads into
the container filesystem where they disappear when the container is replaced.
If you intentionally use container-local storage, opt in explicitly, keep one
replica, and mount a named volume:

\`\`\`bash
docker run -d --name ${name} --env-file .env.local -e STORAGE_DRIVER=local -v ${name}_uploads:/app/data/uploads -p 127.0.0.1:3000:3000 ${name}
\`\`\`

\`STOPSIGNAL SIGTERM\` selects the signal but does not extend Docker's default
10-second timeout. Always retain the Compose grace period or use
\`docker stop --time ${DEPLOY_STOP_GRACE_SECONDS}\` for standalone containers.

## Verification boundary

Generation checks the emitted Dockerfile, Compose file, lockfile guard, and
health check as text; no gate in this repository builds the image or starts a
container. Run the build and the health probe on the target engine before
relying on the deployment.
`;
}

export interface FlyGuideLayout {
  readonly framework?: "nextjs" | "tanstack-start";
  readonly notifications?: boolean;
  readonly cache?: boolean;
  readonly agent?: boolean;
}

export function flyDeploymentGuideContent(
  expectedBunVersion: string,
  singleReplica = false,
  database: "postgres" | "convex" | "none" = "postgres",
  projectName = "app",
  harnessWorkflowPath?: string,
  auth = true,
  layout: FlyGuideLayout = {},
): string {
  const appName =
    projectName
      .replace(/[^a-z0-9-]/g, "-")
      .toLowerCase()
      .replace(/^-+|-+$/g, "") || "app";
  const publicAppKey =
    layout.framework === "tanstack-start" ? "VITE_APP_URL" : "NEXT_PUBLIC_APP_URL";
  const publicConvexKey =
    layout.framework === "tanstack-start" ? "VITE_CONVEX_URL" : "NEXT_PUBLIC_CONVEX_URL";
  const runtimeEnvironment = `
## Runtime environment

Fly injects secrets as process environment variables at runtime. \`fly.toml\`
\`[env]\` is for non-secrets only. Set these before the first deploy:

\`\`\`bash
fly secrets set SITE_URL="https://app.example.com"
fly secrets set ${publicAppKey}="https://app.example.com"
${
  auth
    ? `fly secrets set BETTER_AUTH_URL="https://app.example.com"
fly secrets set BETTER_AUTH_SECRET="<32+ character random secret>"
fly secrets set TRUSTED_PROXY=true
`
    : ""
}${
    layout.notifications
      ? `fly secrets set NOTIFICATION_TOKEN_ENCRYPTION_KEY="<43 character base64url key>"
`
      : ""
  }${
    layout.cache
      ? `fly secrets set UPSTASH_REDIS_REST_URL="https://..." UPSTASH_REDIS_REST_TOKEN="..."
`
      : ""
  }${
    layout.agent
      ? `fly secrets set HARNESS_INTERNAL_AUTH_SECRET="<32+ character random secret>"
fly secrets set AI_GATEWAY_API_KEY="..."${layout.framework === "tanstack-start" ? `\nfly secrets set EVE_NEXT_PRODUCTION_ORIGIN="https://harness.example.com"` : ""}
`
      : ""
  }${
    database === "convex"
      ? `fly secrets set CONVEX_URL="https://..." CONVEX_SITE_URL="https://..." ${publicConvexKey}="https://..."
`
      : ""
  }\`\`\`

${auth ? "`BETTER_AUTH_URL` must be the deployed HTTPS origin. `TRUSTED_PROXY=true` is required for every non-local auth origin: Fly terminates TLS at its proxy, and startup refuses a non-local URL without it (rate limiting would otherwise collapse into one shared fallback bucket).\n" : ""}Database credentials are covered above; public \`NEXT_PUBLIC_\`/\`VITE_\` values are embedded at build time and must never carry secrets.
`;
  const harnessVolumeSection = harnessWorkflowPath
    ? `
## Harness volume ownership

Fly mounts volumes owned by \`root\`, while the application image runs as
\`1000:1000\`. A fresh \`harness_workflow_data\` volume therefore cannot accept
Workflow state until it is initialized. Before the first deploy (and while no
other Machine has the volume attached), run a temporary root Machine from a
public image:

\`\`\`bash
fly machine run debian:bookworm-slim --app ${appName} --region iad \\
  --volume harness_workflow_data:${harnessWorkflowPath} \\
  --rm chown -R 1000:1000 ${harnessWorkflowPath}
\`\`\`

If the app already deployed, the equivalent recovery is:

\`\`\`bash
fly ssh console -u root -C "chown -R 1000:1000 ${harnessWorkflowPath}"
\`\`\`

Docker Compose initializes an empty named volume from the image directory and
keeps that ownership; Fly volumes do not, so this step is Fly-specific.
`
    : "";
  const replicaRule = singleReplica
    ? `\n## Single-replica profiles

This profile uses process-local admission or Workflow state. \`fly.toml\` has no
setting that caps the number of Machines, so enforce the invariant
operationally before and during deploy:

\`\`\`bash
fly scale count app=1
\`\`\`

Add \`--ha=false\` to the \`fly deploy\` command above so Fly does not create a
spare Machine. Keep one app Machine until a shared transactional adapter
replaces the process-local state.
`
    : "";
  const databaseSections =
    database === "postgres"
      ? `
## Migrations

Apply migrations before deploying, from a checkout (or CI) with development
dependencies installed and \`DATABASE_URL\` pointing at the production database:

\`\`\`bash
DATABASE_URL="postgresql://user:password@host:5432/database" bun run db:migrate
\`\`\`

\`drizzle-kit\` is a development dependency and is not present in the production
image, so this cannot run as a Fly \`release_command\`. Process environment
values override \`--env-file=.env.local\`, so the command cannot silently target
the local development database. Run \`bun run db:generate\` first when the schema
changed.

The deployed Machine reads runtime values from Fly secrets, not from
\`.env.local\`. Set the same connection values you migrated against:

\`\`\`bash
fly secrets set DATABASE_URL="postgresql://user:password@host:5432/database"
\`\`\`

Alternatively set the individual values:
\`fly secrets set POSTGRES_USER=... POSTGRES_PASSWORD=... POSTGRES_HOST=... POSTGRES_PORT=... POSTGRES_DB=...\`.
Setting secrets restarts Machines; pass \`--stage\` to defer the restart.
`
      : "";
  const convexSection =
    database === "convex"
      ? `
## Convex backend

The Machine runs the web application only; Convex functions and schema are
deployed separately. Push them and configure the Convex function environment
before the first deploy:

\`\`\`bash
CONVEX_DEPLOY_KEY="<production deploy key>" bun run convex:deploy
bunx convex env set --prod NAME VALUE
\`\`\`

The Convex function environment is separate from Fly secrets.${
          auth
            ? " Generated auth functions need `BETTER_AUTH_SECRET`, `SITE_URL`, `BETTER_AUTH_URL`, and `CONVEX_SITE_URL` to match the web runtime."
            : ""
        } Give the Machine \`CONVEX_URL\`, \`CONVEX_SITE_URL\`, and the public Convex URL
variable (\`NEXT_PUBLIC_CONVEX_URL\` or \`VITE_CONVEX_URL\`) with \`fly secrets set\`.
`
      : "";
  const applicationSection = `
## Create the application

Fly does not create an application from \`fly deploy\`. Create it once, and create
the Harness volume before the first deploy when \`fly.toml\` declares a mount:

\`\`\`bash
fly apps create ${appName}
${harnessWorkflowPath ? "fly volumes create harness_workflow_data --region iad --size 1\n" : ""}\`\`\`

\`fly launch --no-deploy\` is an alternative that reads the existing \`fly.toml\`
and creates the app without deploying; keep the generated configuration and
decline any offered database.${
    harnessWorkflowPath
      ? " The Harness mount needs the named volume in the Machine's region, and Fly volumes are machine-local."
      : ""
  }
`;
  const cacheSection = `
## Build cache and .env.local

BuildKit does not include the build secret contents in the layer cache key, so
editing \`.env.local\` alone can reuse a stale build layer. Pass a changed digest
(or rebuild without cache):

\`\`\`bash
fly deploy --build-arg GHOSTINIT_BUILD_CONFIG_DIGEST="$(sha256sum .env.local | cut -d' ' -f1)" \\
  --build-secret "ghostinit_env_b64=$(base64 < .env.local | tr -d '\\r\\n')"
\`\`\`

On PowerShell, hash with \`(Get-FileHash .env.local -Algorithm SHA256).Hash\`.
`;
  const verificationSection = `
## Verification boundary

Generation checks the emitted Dockerfile, \`fly.toml\`, lockfile guard, and
health check as text; no gate in this repository builds the image or deploys to
Fly. Run the build and the health probe on the target before relying on the
deployment.
`;
  return `# Fly.io production contract

The Docker build requires the base64-encoded \`.env.local\` as an ephemeral
BuildKit secret. It is decoded only inside one build step and is never retained
in an image layer.
Replace every required \`REPLACE_WITH_*\` value before deploying; selected
provider schemas intentionally fail closed when configuration is incomplete.

Fly uses the generated Dockerfile and requires a regular root \`bun.lock\`.
After \`--no-install\`, run \`bun run install:bootstrap\` using Bun \`${expectedBunVersion}\` before
\`fly deploy\`; the image build fails before dependency installation otherwise.
The generated \`bunfig.toml\` applies the ${v.supplyChain.minimumReleaseAgeSeconds}-second
minimum package age to both image installs with no unreviewed exclusions.
${applicationSection}
POSIX shell:

\`\`\`bash
fly deploy --build-secret "ghostinit_env_b64=$(base64 < .env.local | tr -d '\\r\\n')"
\`\`\`

PowerShell:

\`\`\`powershell
$encoded = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path '.env.local')))
fly deploy --build-secret "ghostinit_env_b64=$encoded"
\`\`\`

The generated service checks \`${DEPLOY_HEALTH_PATH}\` before routing traffic
and grants ${DEPLOY_STOP_GRACE_SECONDS} seconds after SIGTERM for graceful
shutdown.
${replicaRule}${runtimeEnvironment}${harnessVolumeSection}${databaseSections}${convexSection}${cacheSection}${verificationSection}`;
}

export interface VercelGuideLayout {
  readonly mode: "monorepo" | "single";
  readonly framework: "nextjs" | "tanstack-start";
  readonly database?: "postgres" | "convex" | "none";
  readonly auth?: boolean;
  readonly agent?: boolean;
  readonly notifications?: boolean;
  readonly cache?: boolean;
}

export function vercelDeploymentGuideContent(
  selector: string | undefined,
  exactBun: string,
  layout: VercelGuideLayout,
): string {
  const monorepo = layout.mode === "monorepo";
  const rootDirectory = monorepo ? "apps/web" : "the repository root";
  const configPath = monorepo ? "apps/web/vercel.json" : "vercel.json";
  const outputDirectory = layout.framework === "tanstack-start" ? ".vercel/output" : ".next";
  const publicConvexKey =
    layout.framework === "tanstack-start" ? "VITE_CONVEX_URL" : "NEXT_PUBLIC_CONVEX_URL";
  const publicAppKey =
    layout.framework === "tanstack-start" ? "VITE_APP_URL" : "NEXT_PUBLIC_APP_URL";
  // Vercel ranks package.json engines over bunVersion. The Next monorepo web
  // manifest and the single-mode root manifest declare engines.node when the
  // Agent is enabled, so advertising bunVersion there would promise a Bun
  // function runtime Vercel does not select.
  const nodeEngineWins =
    selector !== undefined &&
    layout.agent === true &&
    (layout.mode === "single" || layout.framework === "nextjs");
  const bunContract = selector
    ? nodeEngineWins
      ? `## Function runtime

The project package manifest declares \`engines.node\`, and Vercel documents
package \`engines\` as taking precedence over \`bunVersion\`. This profile's
\`${configPath}\` therefore omits \`bunVersion\`: functions run on Vercel's
Node.js runtime, while install and build still execute exact Bun
\`${exactBun}\` and the Bun-managed dependency graph. Do not add \`bunVersion\`
back unless the Node engine declaration is removed.

Vercel only interprets the major line of \`engines.node\` (for example \`24.x\`),
not the exact patch. The exact Node \`${v.runtime.node}\` pin remains
authoritative for local and CI tooling and for the Docker/Fly images; do not
assume Vercel functions execute that exact patch.

`
      : `## Bun runtime

Vercel accepts \`${selector}\` and manages its patch version automatically.
The generated install and build commands still execute exact Bun \`${exactBun}\`.

Function execution can advance within the Bun 1.4 patch line when Vercel updates
its managed runtime; Docker and Fly remain the targets for a byte-exact runtime.

`
    : "";
  const runtimeEnvironment = `
## Runtime environment

Vercel does not read the repository \`.env.local\`. Set runtime values in the
Vercel project (Settings → Environment Variables) for Production and for every
Preview/Development environment you deploy.
${
  layout.database === "postgres"
    ? `
PostgreSQL:
- \`DATABASE_URL\`, or \`POSTGRES_USER\`, \`POSTGRES_PASSWORD\`, \`POSTGRES_HOST\`,
  \`POSTGRES_PORT\`, and \`POSTGRES_DB\`. \`DATABASE_URL\` wins when both are set.
`
    : ""
}${
    layout.database === "convex"
      ? `
Convex:
- \`CONVEX_DEPLOYMENT\`, \`CONVEX_URL\`, \`CONVEX_SITE_URL\`, and \`${publicConvexKey}\`.
- \`CONVEX_DEPLOY_KEY\` when Convex functions are deployed from Vercel or CI.
`
      : ""
  }${
    layout.auth
      ? `
Authentication:
- \`BETTER_AUTH_SECRET\` and \`BETTER_AUTH_URL\` (the deployed HTTPS origin).
- \`TRUSTED_PROXY=true\`: Vercel terminates TLS at its edge proxy, so every
  non-local \`BETTER_AUTH_URL\` needs it or rate limiting collapses into one
  shared fallback bucket.
`
      : ""
  }
Application origin:
- \`${publicAppKey}\` (the deployed HTTPS origin)${
    layout.database === "convex" ? " and `SITE_URL`" : ""
  }.${layout.notifications || layout.cache || layout.agent ? "\n\nCapability values:" : ""}${
    layout.notifications
      ? `
- \`NOTIFICATION_TOKEN_ENCRYPTION_KEY\` (the same 32+ character self-issued key used to protect device tokens).`
      : ""
  }${
    layout.cache
      ? `
- \`UPSTASH_REDIS_REST_URL\` and \`UPSTASH_REDIS_REST_TOKEN\` for the shared rate limiter and cache.`
      : ""
  }${
    layout.agent
      ? `
- \`HARNESS_INTERNAL_AUTH_SECRET\` (32+ characters, shared by the web facade and the Harness runtime) and \`AI_GATEWAY_API_KEY\` unless the deployment uses Vercel OIDC.${
          layout.framework === "tanstack-start"
            ? " TanStack Start also needs `EVE_NEXT_PRODUCTION_ORIGIN` naming the Harness origin."
            : ""
        }`
      : ""
  }

\`NEXT_PUBLIC_\`/\`VITE_\` values are embedded at build time; never put database
credentials or server secrets behind those prefixes.
`;
  const agentSection = layout.agent
    ? `
## Agent backend

${
  layout.framework === "nextjs"
    ? `Next.js mounts the Harness through \`withEve()\`, so the web application and the Harness runtime deploy as **one** Vercel project. Do not create a second project: \`withEve()\` writes the Harness service into the build output and routes its runtime paths to it. Leave \`EVE_NEXT_PRODUCTION_ORIGIN\` empty so the facade stays same-origin, set \`HARNESS_INTERNAL_AUTH_SECRET\` on that project, and either rely on the \`VERCEL_OIDC_TOKEN\` Vercel injects or set \`AI_GATEWAY_API_KEY\`. Authored schedules become Vercel Cron Jobs as part of the same deployment, and durable runs use Vercel Workflow with Vercel Sandbox, so no local volume is involved.`
    : `TanStack Start does not mount the Harness through \`withEve()\`; its authenticated \`/api/agent\` facade proxies to a private Harness backend. Deploy that backend as a **second Vercel project** and wire both directions:

1. ${
        monorepo
          ? "Deploy the Harness from `apps/harness`: run `eve link` then `eve deploy` there, or create a Git-connected Vercel project whose Root Directory is `apps/harness`."
          : "Deploy the Harness from the repository root, which single mode shares with the web app. The root `vercel.json` pins the web build command, and Vercel gives that file precedence over project settings, so a second Vercel project on the same Root Directory cannot use a Harness-only build command. Run `eve link` then `eve deploy` from the project root instead, or create the second project from a separate checkout that omits the web `vercel.json`."
      } The \`vercel\` Nitro preset applies whenever \`VERCEL\` is set, so the build writes \`.vercel/output\`.
2. Give the Harness project the same database and auth values as the web project (\`DATABASE_URL\` or \`CONVEX_*\`, \`BETTER_AUTH_SECRET\`, \`BETTER_AUTH_URL\`, \`SITE_URL\`), plus \`HARNESS_INTERNAL_AUTH_SECRET\` and either \`AI_GATEWAY_API_KEY\` or Vercel OIDC.
3. In the web project, set \`EVE_NEXT_PRODUCTION_ORIGIN\` to the Harness HTTPS origin in both the build and runtime environments, and set the same \`HARNESS_INTERNAL_AUTH_SECRET\`.
4. Keep \`/harness/\` (health, sessions, streams, tools, channels, subagents) and \`/.well-known/workflow/\` (Workflow callbacks) reachable at the Harness ingress without rewriting them; the web facade is the only public entrypoint.`
}
`
    : "";
  const verificationSection = `
## Verification boundary

Generation checks the emitted \`${configPath}\`, commands, and this guide as
text; no gate in this repository runs a Vercel deployment. Exercise a preview
deployment and the health route before promoting to production.
`;
  const migrationSections =
    layout.database === "postgres"
      ? `
## Migrations before the first deploy

The application does not migrate on startup, and \`drizzle-kit\` is a
development dependency absent from the deployed function. Apply migrations
from a checkout or CI with development dependencies installed, against the
production database, before the first deploy and whenever the schema changes:

\`\`\`bash
DATABASE_URL="postgresql://user:password@host:5432/database" bun run db:migrate
\`\`\`

Process environment values override \`--env-file=.env.local\`, so this cannot
silently migrate the local development database. Run \`bun run db:generate\`
first when the schema changed.
`
      : layout.database === "convex"
        ? `
## Backend before the first deploy

Convex deploys functions and schema together. Push the production deployment
before the first Vercel deploy and after every backend change:

\`\`\`bash
CONVEX_DEPLOY_KEY="<production deploy key>" bun run convex:deploy
\`\`\`

Convex function environment variables are separate from Vercel's; set them
with \`bunx convex env set --prod NAME VALUE\` (for example
\`BETTER_AUTH_SECRET\`, \`SITE_URL\`, and \`BETTER_AUTH_URL\`).
`
        : "";
  return `# Vercel deployment contract

## Root Directory

Set the Vercel project Root Directory to \`${rootDirectory}\`. Vercel runs the
install and build commands from that directory, and it is the only place where
\`${configPath}\` is read; a \`vercel.json\` outside the Root Directory is ignored.

${
  monorepo
    ? `The generated commands begin with \`cd ../..\` so they execute at the
repository root, where \`bun.lock\`, \`scripts/require-bun-lock.mjs\`, and the
Turbo workspace graph live. Keep "Include source files outside of the Root
Directory in the Build Step" enabled (the default for new projects), and let
Vercel detect the package manager from the repository-root lockfile. The
output directory is relative to the Root Directory: \`${outputDirectory}\`.

`
    : `The generated commands execute at the repository root, where \`bun.lock\`
and \`scripts/require-bun-lock.mjs\` live. The output directory is
\`${outputDirectory}\`.

`
}Vercel deployment requires a regular root \`bun.lock\`. Both commands first run
\`${DEPLOY_LOCKFILE_GUARD_PATH}\` through the exact Bun toolchain, so a missing,
non-regular, or symbolic-link lock fails before project dependency resolution or
application build. If this project was created with \`--no-install\`, run
\`bun run install:bootstrap\` using Bun \`${exactBun}\` before deploying. That
install reads the generated \`bunfig.toml\` and enforces a
${v.supplyChain.minimumReleaseAgeSeconds}-second minimum package age with no unreviewed exclusions.

${bunContract}${runtimeEnvironment}${agentSection}${migrationSections}${verificationSection}`;
}
