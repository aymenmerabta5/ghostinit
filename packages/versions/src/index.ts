/**
 * GhostInit Dependency Version Registry
 *
 * Single source of truth for exact dependency versions used in generated
 * projects. CLI code must import from this registry when writing package.json
 * and config files so we never accidentally publish floating versions.
 *
 * Versions were researched from official npm registry, project docs, and the
 * Registry and compatibility checks are enforced by `bun run check:versions`.
 */

export const ghostinitVersion = "0.1.1" as const;

export type ReleaseAgeExceptionTarget = "expo" | "electron" | "cloudflare";

export interface ReleaseAgeException {
  readonly package: string;
  readonly version: string;
  /** Exact earlier release this exception replaces; must be lower than `version`. */
  readonly supersedes: string;
  readonly appliesTo: readonly ReleaseAgeExceptionTarget[];
  /**
   * Why the seven-day delay may be skipped:
   * - `advisory`: `supersedes` is affected by the named advisories and
   *   `version` is their patched release.
   * - `deprecated`: `supersedes` is deprecated upstream and `version` is its
   *   supported successor (no advisory exists for a deprecation).
   */
  readonly justification: "advisory" | "deprecated";
  /** Advisory identifiers affecting `supersedes`; required for `advisory`. */
  readonly advisories: readonly string[];
  readonly reason: string;
  /** After this instant the exception cannot bypass the release-age gate. */
  readonly expiresAt: string;
}

export interface SupplyChainPolicy {
  readonly minimumReleaseAgeSeconds: number;
  readonly releaseAgeExceptions: readonly ReleaseAgeException[];
}

/**
 * Minimum npm package age accepted by generated and host installs.
 *
 * The seven-day delay applies to every package by default. A release-age
 * exception is the only bypass: it is an exact `package@version` record that
 * replaces one exact earlier release (`supersedes`), is scoped to the app
 * targets that need it, states why the bypass is safe (an advisory affecting
 * the replaced release, or its upstream deprecation), and expires. The
 * matching override pins the same exact version, and the generated auditor
 * rejects every other resolved version, so the name-based Bun exclusion
 * cannot smuggle in an unreviewed release. Expired exceptions remain immutable
 * pins but no longer bypass the age gate.
 */
export const supplyChain = {
  minimumReleaseAgeSeconds: 604800,
  releaseAgeExceptions: [] as readonly ReleaseAgeException[],
} as const satisfies SupplyChainPolicy;

const EXACT_RELEASE = /^\d+\.\d+\.\d+$/;

function compareExactRelease(left: string, right: string): number {
  const [a = "", b = ""] = [left, right];
  const leftParts = a.split(".").map(Number);
  const rightParts = b.split(".").map(Number);
  for (let index = 0; index < 3; index++) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Fail closed on a malformed exception policy. Expiry is deliberately not
 * rejected here: an expired exception is a valid immutable pin that simply
 * stops bypassing the age gate.
 */
export function assertReleaseAgeExceptions(
  exceptions: readonly ReleaseAgeException[],
  targets: readonly ReleaseAgeExceptionTarget[] = ["expo", "electron", "cloudflare"],
): void {
  const seen = new Set<string>();
  for (const exception of exceptions) {
    const label = `${exception.package}@${exception.version}`;
    if (!EXACT_RELEASE.test(exception.version) || !EXACT_RELEASE.test(exception.supersedes)) {
      throw new Error(`Release-age exception ${label} must use exact x.y.z versions.`);
    }
    if (compareExactRelease(exception.supersedes, exception.version) >= 0) {
      throw new Error(
        `Release-age exception ${label} must supersede an older release (got ${exception.supersedes}).`,
      );
    }
    if (seen.has(label)) throw new Error(`Duplicate release-age exception ${label}.`);
    seen.add(label);
    if (
      exception.appliesTo.length === 0 ||
      new Set(exception.appliesTo).size !== exception.appliesTo.length
    ) {
      throw new Error(`Release-age exception ${label} must list unique app targets.`);
    }
    for (const target of exception.appliesTo) {
      if (!targets.includes(target)) {
        throw new Error(`Release-age exception ${label} names unknown target ${target}.`);
      }
    }
    if (exception.justification === "advisory" && exception.advisories.length === 0) {
      throw new Error(`Release-age exception ${label} needs the advisories it fixes.`);
    }
    if (Number.isNaN(Date.parse(exception.expiresAt))) {
      throw new Error(`Release-age exception ${label} has an invalid expiry.`);
    }
    if (exception.reason.trim().length === 0) {
      throw new Error(`Release-age exception ${label} needs a reason.`);
    }
  }
}

assertReleaseAgeExceptions(supplyChain.releaseAgeExceptions);

export const runtime = {
  bun: "1.4.5",
  node: "24.19.0", // LTS target; do not replace with the current non-LTS Node line
  // Match the selected Node LTS line even though DefinitelyTyped's latest tag follows Node 26.
  "@types/node": "24.19.1",
  // Bun toolchain declarations. Generated manifests emit `^${runtime.bun}`;
  // the reviewed 1.4.5 line is held to match the pinned Bun toolchain.
  "bun-types": "1.4.5",
  "server-only": "0.0.1",
} as const;

export const typescript = {
  typescript: "7.0.2",
} as const;

export const nextStack = {
  next: "16.4.6",
  react: "19.3.1",
  "react-dom": "19.3.1",
  "@types/react": "19.3.0",
  "@types/react-dom": "19.3.0",
} as const;

/** Expo SDK 57's React line, kept separate from the npm-latest web stack. */
export const expoReact = {
  react: "19.2.3",
  "react-dom": "19.2.3",
  "@types/react": "19.2.18",
} as const;

export const database = {
  "drizzle-orm": "0.45.4",
  "drizzle-kit": "0.31.11",
  pg: "8.23.1",
  "@types/pg": "8.23.1",
} as const;

export const convex = {
  // The templates are written against the 0.12.x API surface: `convexAdapter`,
  // `createClient`, `createApi`, the `/auth-config`, `/client/plugins`, `/react`
  // and `/react-start` subpaths, and `convexBetterAuthNextJs` from `/nextjs`.
  // NONE of those exist in 0.8.7 — that mismatch made every Convex project fail
  // at module load, and `convex deploy` fail on a missing `/auth-config` subpath.
  //
  // @convex-dev/better-auth@0.13.1 peers on convex ^1.25.0 and
  // better-auth >=1.7.25 <1.8.0. The 0.12.x line cannot take the 1.7 auth
  // group, and the 1.6 auth line is affected by the GHSA-965c-763c-88jm,
  // GHSA-r4xp-prcw-77qf, and GHSA-q84f-53jg-9ppm advisories, so both move
  // together. 0.13.1 keeps the 0.12 export surface used by the templates.
  convex: "1.51.0",
  "@convex-dev/better-auth": "0.13.1",
} as const;

export const auth = {
  // 1.7.29 is the registry latest but is younger than the seven-day release
  // age policy; 1.7.28 is the newest eligible release and already carries the
  // 1.7.7 security fixes for the advisories above.
  "better-auth": "1.7.28",
  "@better-auth/core": "1.7.28",
  // Passkeys moved to a dedicated official package in Better Auth 1.6.
  // Keep this exact pin aligned with better-auth so their plugin types agree.
  "@better-auth/passkey": "1.7.28",
  // Expo client plugin — must track the better-auth version above.
  "@better-auth/expo": "1.7.28",
} as const;

export const orpc = {
  "@orpc/server": "1.16.5",
  "@orpc/contract": "1.16.5",
  // Held: the only published stable 2.0.0 is a 2024 accidental release marked
  // deprecated, and oRPC v2 itself is beta-only (2.0.0-beta.54). v2 also
  // changes the wire format, so a migration must upgrade every client and
  // server together. See evidence hold `orpc-v2-beta-only`.
  "@orpc/client": "1.16.5",
  "@orpc/openapi": "1.16.5",
  "@orpc/react-query": "1.16.5",
  "@orpc/zod": "1.16.5",
  // NOTE: @orpc/next is intentionally omitted. Its latest 1.14.11 release is
  // deprecated as an accidental v2 publish and points to an unpublished
  // 1.14.12. GhostInit uses RPCHandler route handlers directly and keeps
  // Server Actions as plain Next.js actions.
} as const;

export const validation = {
  zod: "4.6.7",
  "@t3-oss/env-nextjs": "0.13.11",
  // env-core is used for TanStack Start, where the public prefix is VITE_ rather
  // than the NEXT_PUBLIC_ that env-nextjs hardcodes.
  "@t3-oss/env-core": "0.13.11",
} as const;

export const tanstack = {
  "@tanstack/react-query": "5.108.4",
  "@tanstack/react-form": "1.33.5",
  // Keep every package that owns QueryClient types on the React Query line.
  // Mismatched private fields make QueryClient nominally incompatible.
  "@tanstack/query-async-storage-persister": "5.108.4",
  "@tanstack/query-persist-client-core": "5.108.4",
} as const;

export const tanstackStart = {
  "@tanstack/react-start": "1.168.60",
  "@tanstack/react-router": "1.170.41",
  "@tanstack/react-router-ssr-query": "1.167.3",
  "@tanstack/router-plugin": "1.168.42",
  // `tsr generate` writes src/routeTree.gen.ts. Without it a freshly generated
  // TanStack project cannot typecheck: every createFileRoute("/path") call has no
  // route tree to resolve against. The codegen packages lag react-router's line;
  // 1.167.x is the newest published.
  "@tanstack/router-cli": "1.167.40",
  "@tanstack/react-router-devtools": "1.167.2",
  // Nitro's current release is prerelease-labelled but supports both Vite 7 and
  // Vite 8 and carries the maintained h3 line. Its config and WebSocket runtime
  // APIs differ from 3.0.0, so keep this pin coupled to the generated Nitro
  // config/runtime compatibility tests.
  vite: "7.3.7",
  "@vitejs/plugin-react": "5.2.0",
  nitro: "3.0.260610-beta",
  "@tailwindcss/vite": "4.3.5",
  "vite-tsconfig-paths": "6.1.1",
} as const;

/**
 * Cloudflare Worker deployment tooling. These are the newest stable releases
 * admitted by the repository's seven-day release-age snapshot.
 */
export const cloudflare = {
  // 1.20.19 declares Next >=16.4.5; earlier 1.20.x releases predate the Next
  // 16.4 manifest loader and serve every Worker page as a 500.
  "@opennextjs/cloudflare": "1.20.19",
  // Required exactly by @opennextjs/cloudflare 1.20.19 and covered by the
  // reviewed Windows copyTracedFiles patch (see OPENNEXT_AWS_WINDOWS_PATCH_*
  // in src/templates/root/cloudflare.ts); rebase the patch before moving off
  // this release.
  "@opennextjs/aws": "4.2.1",
  "@cloudflare/vite-plugin": "1.70.1",
  // GHSA-rgj7-g3m4-5g8c: Miniflare's exact 0.35.2 pin needs the patched decoder.
  sharp: "0.35.5",
  dotenv: "17.4.2",
  wrangler: "4.168.0",
} as const;

export const styling = {
  tailwindcss: "4.3.5",
  "@tailwindcss/postcss": "4.3.5",
  postcss: "8.5.33",
  autoprefixer: "10.7.0", // only used if legacy pipeline required
} as const;

/**
 * Web motion stack. Motion drives entrance, stagger, and presence in client
 * primitives; GSAP with @gsap/react choreographs the landing schematic.
 * 15.0.3 is inside the seven-day release window, so 15.0.2 is the eligible pin.
 */
export const motion = {
  motion: "15.0.2",
  gsap: "3.15.1",
  "@gsap/react": "2.1.2",
} as const;

export const ui = {
  "@fontsource-variable/geist": "5.3.0",
  "@fontsource-variable/geist-mono": "5.3.0",
  "@fontsource-variable/noto-sans-arabic": "5.3.0",
  "@fontsource-variable/bricolage-grotesque": "5.3.1",
  shadcn: "4.23.0",
  "@base-ui/react": "1.9.0",
  "lucide-react": "1.79.0",
  clsx: "2.1.1",
  "tailwind-merge": "3.7.1",
  "class-variance-authority": "0.7.1",
  sonner: "2.0.8",
  recharts: "3.11.1",
  "react-is": "19.3.1",
  "@types/react-is": "19.3.0",
  "next-themes": "0.4.6",
} as const;

export const tooling = {
  // NOTE: no `biome` entry. This toolchain uses oxlint + oxfmt; the old
  // `biome: "2.5.3"` pin referenced the unscoped `biome` package on npm, which is
  // an unrelated project (Biome ships as @biomejs/biome), and nothing consumed it.
  oxlint: "1.95.0",
  oxfmt: "0.80.0",
  turbo: "2.11.13",
  husky: "9.1.7",
  // oxc-parser is breaking-change-prone (AST shape changes across minor).
  // Pin to exact version, no ^. Parser extraction in src/lib/architecture/parsers/imports.ts
  // must tolerate shape changes via defensive checks; only that file needs update on bump.
  "oxc-parser": "0.160.0",
} as const;

export const testing = {
  "@electric-sql/pglite": "0.5.8",
  "@electric-sql/pglite-socket": "0.2.10",
  playwright: "1.65.1",
} as const;

export const eve = {
  // Validated 0.44 line: the generated agent/sandbox surface targets this
  // API (SandboxDefinition, justbash/vercel factories). Later 0.7x minors
  // restructured the sandbox exports; migrate deliberately, not by bump.
  eve: "0.44.4",
  ai: "7.0.181",
  // eve 0.44 peers just-bash ^3.1.0, so the 3.6 line stays inside its range.
  "just-bash": "3.6.1",
  // Agent transcript Markdown: streaming-safe GFM with Shiki code blocks.
  streamdown: "2.8.1",
  "@streamdown/code": "2.0.1",
  // AI Gateway catalog metadata, not npm package versions. Pinning the model
  // id and context window keeps agent compilation independent of a network
  // fetch to /v1/models/catalog. Both are registered as non-npm values in
  // evidence/compatibility/dependency-versions.json.
  harnessModel: "anthropic/claude-sonnet-5",
  harnessModelContextWindowTokens: "1000000",
} as const;

export const billing = {
  stripe: "22.6.2",
  "@chargily/chargily-pay": "2.1.0",
  "@paddle/paddle-node-sdk": "3.12.0",
  "@paddle/paddle-js": "1.6.6",
  "@polar-sh/sdk": "0.49.0",
  "@polar-sh/nextjs": "0.9.6",
} as const;

export const analytics = {
  // Both were previously pinned to versions that do not exist on npm
  // (posthog-js 1.233.2, posthog-node 4.20.1), so `bun install` failed in every
  // generated project. Every replacement below is registry-validated; Node 5's
  // native-fetch/GZip transport requires the generated analytics runtime gate.
  "posthog-js": "1.454.2",
  "posthog-node": "5.55.0",
  "posthog-react-native": "4.87.2",
} as const;

export const email = {
  resend: "6.39.0",
  // React Email 6 consolidates components, rendering, and Tailwind exports.
  // The former components/tailwind packages are deprecated on npm.
  "react-email": "6.11.16",
} as const;

export const cache = {
  "@upstash/redis": "1.41.1",
} as const;

export const electron = {
  // electron-vite 6 peers vite ^6 || ^7 || ^8, so it stays compatible with the
  // Vite 7 line the TanStack Start app is validated on.
  electron: "45.4.1",
  "electron-vite": "6.0.0",
  // npm's `latest` tag lags at 26.18.0; `v26` is the maintained stable line.
  "electron-builder": "26.18.1",
  "electron-updater": "6.8.12",
  "electron-store": "12.0.0",
} as const;

export const i18n = {
  "next-intl": "4.16.1",
} as const;

export const pdf = {
  "@react-pdf/renderer": "4.9.1",
  "dejavu-fonts-ttf": "2.37.3",
  pdfkit: "0.21.0",
  qrcode: "1.5.4",
  "@types/qrcode": "1.5.6",
} as const;

export const interactive = {
  // Must match the host package.json. Clack 1.x is ESM-only; the CLI loads it
  // lazily through a native dynamic import.
  "@clack/prompts": "1.9.0",
} as const;

export const postgresDocker = {
  image: "postgres:18.6",
} as const;

export const expo = {
  // Keep this matrix on Expo SDK 57's compatibility ranges while selecting
  // releases that satisfy the supply-chain age policy. Native manifests use
  // exact/tilde ranges rather than generic carets so independently released
  // packages do not drift onto incompatible React Native/Reanimated/Worklets lines.
  expo: "57.0.16",
  "@expo/metro-runtime": "57.0.13",
  "expo-constants": "57.0.14",
  "expo-device": "57.0.1",
  "expo-file-system": "57.0.5",
  "expo-linking": "57.0.7",
  "expo-router": "57.0.16",
  "expo-network": "57.0.1",
  "expo-secure-store": "57.0.1",
  "expo-sharing": "57.0.15",
  "expo-status-bar": "57.0.1",
  "expo-web-browser": "57.0.2",
  "expo-clipboard": "57.0.1",
  "expo-notifications": "57.0.14",
  "expo-updates": "57.0.17",
  "expo-localization": "57.0.1",
  "@react-native-async-storage/async-storage": "2.2.0",
  "@react-native-community/netinfo": "12.0.1",
  "react-native": "0.86.3",
  "react-native-safe-area-context": "5.7.0",
  "react-native-screens": "4.26.2",
  "react-native-gesture-handler": "2.32.0",
  "react-native-web": "0.21.4",
  "babel-preset-expo": "57.0.8",
} as const;

export const reanimated = {
  "react-native-reanimated": "4.5.1",
} as const;

export const worklets = {
  "react-native-worklets": "0.10.1",
} as const;

export const uniwind = {
  uniwind: "1.14.0",
  "tailwind-variants": "3.3.1",
  "tw-animate-css": "1.4.0",
} as const;

export const realtime = {
  ws: "8.23.0",
  "@types/ws": "8.18.2",
  crossws: "0.4.17",
} as const;

export const storage = {
  "@aws-sdk/client-s3": "3.1176.0",
} as const;

/**
 * Pinned transitive overrides emitted into generated manifests.
 *
 * eve 0.44.4 exact-pins undici 8.9.0, which carries HIGH advisories with no
 * eligible upgrade path for the direct range. The flat undici override pins
 * every copy to the reviewed 8.13.1 line. http-cache-semantics floats on a
 * caret range in the Electron toolchain, so its override pins the reviewed
 * 4.3.0 release. That release carries upstream's status/Vary fixes; the 4.2.0
 * advisory was withdrawn and needs no generated patch.
 * Deliberately outside `catalog`: these are override declarations, not
 * direct dependencies, and are audited as their own scopes. Flat (not
 * nested) overrides keep Bun on the v1/v2 lockfile the audit gates parse.
 */
export const dependencyOverrides = {
  undici: "8.13.1",
  // expo-router 57 pins query-string 7, which pins decode-uri-component
  // ^0.2.2. 0.5.1 carries the advisory fix and keeps query-string's API.
  "decode-uri-component": "0.5.1",
  "http-cache-semantics": "4.3.0",
  // convex 1.51.0 exact-pins the vulnerable ws 8.21.0 for its local backend.
  // 8.23.0 is the reviewed release that carries GHSA-37g9-w4hg-h9qr's fix.
  ws: "8.23.0",
} as const;

export const catalog = {
  ...runtime,
  ...typescript,
  ...expoReact,
  ...nextStack,
  ...database,
  ...convex,
  ...auth,
  ...orpc,
  ...validation,
  ...tanstack,
  ...tanstackStart,
  ...cloudflare,
  ...styling,
  ...motion,
  ...ui,
  ...tooling,
  ...testing,
  ...billing,
  ...analytics,
  ...email,
  ...cache,
  ...electron,
  ...i18n,
  ...pdf,
  ...interactive,
  ...expo,
  ...reanimated,
  ...worklets,
  ...uniwind,
  ...realtime,
  ...storage,
} as const;

export type CatalogPackage = keyof typeof catalog;
