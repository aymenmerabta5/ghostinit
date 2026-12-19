import type { FrameworkName, ProjectMode } from "../lib/addons.js";
import { type TemplateFile } from "./shared.js";

/**
 * Cloudflare keeps local variables outside Next/Vite dotenv discovery and uses
 * TanStack's server-only marker rather than the Next-specific poison package.
 */
export function normalizeCloudflareTemplateFiles(
  files: readonly TemplateFile[],
  framework: FrameworkName,
  mode: ProjectMode,
): TemplateFile[] {
  const normalized = files.map((file) => {
    const environmentPath =
      file.path === ".env.local" || file.path === "apps/web/.env.local"
        ? file.path.replace(/\.env\.local$/, ".dev.vars")
        : file.path;
    const deploymentInfrastructure =
      file.path.endsWith("scripts/cloudflare.mjs") ||
      file.path === "scripts/cloudflare-convex.mjs" ||
      file.path === "docs/CLOUDFLARE_DEPLOYMENT.md";
    return {
      ...file,
      path: environmentPath,
      content: deploymentInfrastructure
        ? file.content
        : file.content
            // Native packaging builds receive their public platform values
            // from the process environment: the Cloudflare workspace build
            // deliberately does not read `.dev.vars`, which is allowed to hold
            // only loopback development origins. Point packaging guidance at
            // the build environment instead of renaming it to a file the build
            // ignores.
            .replace(
              /in `\.env\.production\.local` at [^\n]+\nor in the environment of `bun run build`/g,
              "in the environment of `bun run build`",
            )
            .replaceAll(
              " in .env.production.local before packaging",
              " in the shell or CI environment before packaging",
            )
            // Cloudflare's root Worker build rejects every runtime dotenv
            // variant, so any remaining dotenv reference must name the
            // gitignored `.dev.vars` authority rather than a conflicting file.
            .replaceAll(".env.production.local", ".dev.vars")
            .replaceAll(".env.local", ".dev.vars")
            .replaceAll(
              "# Set true only when the origin is private and your proxy overwrites X-Forwarded-For\n# Required for non-local BETTER_AUTH_URL values so rate limiting never shares one fallback bucket",
              "# Local Worker development keeps TRUSTED_PROXY=false\n# For production Convex auth, set TRUSTED_PROXY=true in the target Convex deployment environment; the generated Worker boundary validates CF-Connecting-IP and overwrites X-Forwarded-For",
            ),
    };
  });
  // TanStack's Vite adapter aliases the neutral `server-only` marker to
  // `@tanstack/react-start/server-only`. Keeping the source-level neutral marker
  // prevents framework dependencies from leaking into application packages.
  void framework;
  void mode;
  return normalized;
}
