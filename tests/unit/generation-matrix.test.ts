/**
 * Generation-matrix invariants.
 *
 * Every other billing/app test drives the DEFAULT configuration only
 * (`billingFiles({ mode: "monorepo" })` => Next.js + Drizzle). That blind spot let
 * a family of bugs ship in the TanStack and Convex variants while the suite stayed
 * green:
 *
 *   - Convex webhook routes imported `../../../convex/_generated/api` from a file
 *     seven directories deep, so the specifier resolved into the app tree.
 *   - The Agent page (which imports `eve/react`) shipped into monorepo projects
 *     that never enabled the Agent capability.
 *   - The PostHog proxy emitted Next.js route handlers into TanStack Start apps.
 *   - apps/web imported provider SDKs it never declared.
 *
 * These tests assert structural invariants across the whole matrix rather than
 * substring-matching one generated file, so a variant cannot silently diverge.
 */

import { describe, it, expect } from "bun:test";
import { parseSync } from "oxc-parser";
import { parseFile } from "../../src/lib/architecture/parsers/imports";
import { buildProjectGenerationPlan } from "../../src/templates/default";
import {
  resolveCreateConfig,
  type CreateResolutionInput,
} from "../../src/commands/create/resolution.js";
import { GLOBAL_BILLING_PROVIDERS } from "../../src/domain/project/choices.js";
import { BILLING_PROVIDER_PACKAGES } from "../../src/templates/billing/provider-packages.js";
import {
  billing as billingVersions,
  dependencyOverrides,
} from "../../packages/versions/src/index.js";
import type { ProjectConfig } from "../../src/lib/config";
import type { GenerationPlan } from "../../src/domain/generation/types";
import type { TemplateFile } from "../../src/templates/shared";

type Corner = { label: string; config: ProjectConfig; maximal?: boolean };

function cfg(partial: Partial<ProjectConfig>): ProjectConfig {
  return {
    name: "demo",
    runtime: "bun",
    version: "0.1.0",
    mode: "monorepo",
    billing: [],
    features: [],
    database: "postgres",
    framework: "nextjs",
    apps: ["web"],
    ...partial,
  } as ProjectConfig;
}

const CORNER_DEFINITIONS: Corner[] = [
  {
    label: "monorepo/next/postgres/all-billing",
    config: cfg({ billing: ["stripe", "chargily", "paddle", "polar"] }),
  },
  {
    label: "monorepo/next/convex/all-billing",
    config: cfg({ database: "convex", billing: ["stripe", "chargily", "paddle", "polar"] }),
  },
  {
    label: "monorepo/tanstack/postgres/billing",
    config: cfg({ framework: "tanstack-start", billing: ["stripe", "paddle"] }),
  },
  {
    label: "monorepo/tanstack/convex/billing",
    config: cfg({ framework: "tanstack-start", database: "convex", billing: ["stripe"] }),
  },
  { label: "single/next/postgres/billing", config: cfg({ mode: "single", billing: ["stripe"] }) },
  {
    label: "single/next/convex/billing",
    config: cfg({ mode: "single", database: "convex", billing: ["polar"] }),
  },
  {
    label: "monorepo/mobile/convex/billing",
    config: cfg({
      database: "convex",
      apps: ["web", "mobile"],
      billing: ["stripe", "chargily", "paddle", "polar"],
    }),
  },
  {
    label: "monorepo/next/postgres/no-billing+features",
    config: cfg({ features: ["agent", "i18n"] }),
  },
  {
    // Production rejects auth (and every other server capability) without a
    // database, so the database-free corner is a frontend-only web app. The
    // legacy matrix generated auth without a database, a shape create refuses.
    label: "monorepo/next/none/no-billing",
    config: cfg({
      database: "none",
      auth: false,
      api: false,
      email: false,
      analytics: false,
    } as Partial<ProjectConfig>),
  },
  {
    label: "monorepo/next/postgres/frontend+desktop",
    config: cfg({
      preset: "frontend",
      apps: ["desktop"],
      database: "none",
    } as Partial<ProjectConfig>),
  },
  {
    label: "monorepo/next/postgres/web,desktop+billing-all",
    config: cfg({ apps: ["web", "desktop"], billing: ["stripe", "chargily", "paddle", "polar"] }),
  },
  {
    label: "monorepo/tanstack/convex/desktop+billing",
    config: cfg({
      framework: "tanstack-start",
      database: "convex",
      apps: ["web", "desktop"],
      billing: ["stripe"],
    }),
  },
  {
    label: "single/desktop/frontend",
    config: cfg({
      mode: "single",
      apps: ["desktop"],
      preset: "frontend",
      database: "none",
      auth: false,
      api: false,
      email: false,
      analytics: false,
    } as Partial<ProjectConfig>),
  },
  {
    label: "single/mobile/expo/frontend",
    config: cfg({
      mode: "single",
      apps: ["mobile"],
      preset: "frontend",
      database: "none",
      auth: false,
      api: false,
      email: false,
      analytics: false,
    } as Partial<ProjectConfig>),
  },
  {
    // Remote feature flags without auth: the shared query-ownership hooks stay
    // emitted, the API context must not import the authenticated subject helper,
    // and the TanStack route must not depend on the absent protected-route foundation.
    label: "single/tanstack/postgres/feature-flags-no-auth",
    config: cfg({
      mode: "single",
      framework: "tanstack-start",
      featureFlags: "posthog",
      auth: false,
      email: false,
      analytics: false,
    } as Partial<ProjectConfig>),
  },
];

const GLOBAL_PROVIDERS: readonly string[] = GLOBAL_BILLING_PROVIDERS;

/**
 * One maximal corner per mode/framework/database: every capability the renderer
 * can emit at once (deploy, cache, messaging, storage, notifications, jobs, PDF,
 * email, analytics, feature flags, Agent, i18n, manual payments, Node runtime).
 * Billing keeps one global provider because production resolution rejects more
 * than one of Stripe/Paddle/Polar. These corners are the broadest guard against
 * a capability-specific template regression hidden behind a default config.
 */
function maximalConfig(partial: Partial<ProjectConfig>): ProjectConfig {
  return cfg({
    preset: "custom",
    runtime: "node",
    billing: ["stripe", "chargily", "manual"],
    features: ["agent", "i18n"],
    auth: true,
    api: true,
    email: true,
    analytics: true,
    agent: true,
    i18n: true,
    pdf: true,
    messaging: true,
    storage: true,
    notifications: true,
    featureFlags: "posthog",
    jobs: true,
    jobsUserFacingApi: true,
    cache: "redis",
    deploy: "docker",
    ...partial,
  });
}

const MAXIMAL_CORNERS: Corner[] = (["monorepo", "single"] as const).flatMap((mode) =>
  (["nextjs", "tanstack-start"] as const).flatMap((framework) =>
    (["postgres", "convex"] as const).map((database) => ({
      label: `${mode}/${framework}/${database}/maximal`,
      config: maximalConfig({ mode, framework, database }),
      maximal: true,
    })),
  ),
);

/**
 * One representative artifact per capability. If a capability flag were
 * silently dropped by the renderer the maximal config would still "pass" every
 * structural invariant, so the corner must prove it actually emitted the family.
 *
 * The map is keyed by an explicit capability union and typed as a total
 * `Record`, so adding a capability without its marker is a compile error. Each
 * entry also carries the config predicate that says whether the capability is
 * selected; the guard fails when the predicate is true but the artifact is
 * missing, and the negative control below fails when a marker matches a corner
 * that selected nothing.
 */
const MAXIMAL_CAPABILITY_FIELDS = [
  "deploy",
  "cache",
  "messaging",
  "storage",
  "notifications",
  "jobs",
  "pdf",
  "email",
  "analytics",
  "agent",
  "i18n",
  "manualBilling",
  "auth",
  "transport",
  "featureFlags",
] as const;

type MaximalCapability = (typeof MAXIMAL_CAPABILITY_FIELDS)[number];

interface CapabilityMarker {
  readonly pattern: RegExp;
  readonly selected: (config: ProjectConfig) => boolean;
}

const MAXIMAL_CAPABILITY_MARKERS: Record<MaximalCapability, CapabilityMarker> = {
  deploy: { pattern: /(?:^|\/)Dockerfile$/, selected: (config) => config.deploy === "docker" },
  cache: {
    pattern: /(?:^|\/)(?:packages\/cache\/|server\/cache\.ts$)/,
    selected: (config) => config.cache === "redis",
  },
  messaging: { pattern: /messaging/, selected: (config) => config.messaging === true },
  storage: {
    pattern: /(?:^|\/)(?:features\/storage\/|lib\/storage(?:-server)?\.ts$)/,
    selected: (config) => config.storage === true,
  },
  notifications: {
    pattern: /(?:^|\/)notifications\//,
    selected: (config) => config.notifications === true,
  },
  jobs: { pattern: /(?:^|\/)jobs?\//, selected: (config) => config.jobs === true },
  pdf: { pattern: /(?:^|\/)pdf\//, selected: (config) => config.pdf === true },
  email: {
    pattern: /(?:^|\/)(?:packages\/email\/|server\/email\/)/,
    selected: (config) => config.email === true,
  },
  analytics: {
    pattern: /(?:^|\/)(?:packages\/analytics\/|components\/analytics\/index\.ts$)/,
    selected: (config) => config.analytics === true,
  },
  agent: {
    pattern: /(?:^|\/)agent\/agent\.ts$/,
    selected: (config) => config.agent === true || config.features.includes("agent"),
  },
  i18n: {
    pattern: /(?:^|\/)i18n(?:\/|\.ts$)/,
    selected: (config) => config.i18n === true || config.features.includes("i18n"),
  },
  manualBilling: {
    pattern: /(?:^|\/)manual-payments?\//,
    selected: (config) => config.billing.includes("manual"),
  },
  auth: {
    pattern:
      /(?:^|\/)(?:lib\/auth-client\.ts|packages\/auth\/src\/index\.ts|server\/auth\/index\.ts)$/,
    selected: (config) => config.auth === true,
  },
  transport: {
    pattern:
      /(?:^|\/)(?:packages\/api\/src\/index\.ts|server\/api\/|app\/api\/\[\.\.\.path\]\/route\.ts$)/,
    selected: (config) => config.api === true,
  },
  featureFlags: {
    pattern: /feature-flags/,
    selected: (config) => config.featureFlags === "posthog",
  },
};

const CORNERS: Corner[] = [
  ...MAXIMAL_CORNERS,
  ...CORNER_DEFINITIONS.flatMap((corner): Corner[] => {
    const globals = GLOBAL_PROVIDERS.filter((provider) =>
      corner.config.billing?.includes(provider),
    );
    if (globals.length < 2) return [corner];
    return globals.map((provider) => ({
      label: `${corner.label}/${provider}`,
      config: { ...corner.config, billing: [provider, "chargily"] },
    }));
  }),
  ...(["monorepo", "single"] as const).flatMap((mode) =>
    (["nextjs", "tanstack-start"] as const).flatMap((framework) =>
      (["postgres", "convex"] as const).flatMap((database) =>
        (["manual-only", "manual-with-online"] as const).map((variant) => ({
          label: `${mode}/${framework}/${database}/${variant}`,
          config: cfg({
            mode,
            framework,
            database,
            billing: variant === "manual-only" ? ["manual"] : ["manual", "chargily", "stripe"],
          }),
        })),
      ),
    ),
  ),
];

interface GeneratedCorner {
  readonly files: TemplateFile[];
  readonly plan: GenerationPlan;
}

const generatedByConfig = new Map<string, GeneratedCorner>();

/**
 * Map a raw matrix config onto the CLI input shape. `resolveCreateConfig`
 * normally derives auth/api/email/analytics from the preset and can only turn
 * them on for saas/frontend, so a corner whose explicit booleans disagree with
 * the preset is expressed through the custom preset with every boolean passed
 * explicitly. That keeps the corner's selected capabilities identical while
 * still exercising the real create resolution.
 */
function resolutionInputFor(config: ProjectConfig): CreateResolutionInput {
  const preset = config.preset ?? "saas";
  const effective = {
    auth: config.auth ?? preset === "saas",
    api: config.api ?? preset === "saas",
    email: config.email ?? preset === "saas",
    analytics: config.analytics ?? preset === "saas",
  };
  const presetDefault = preset === "saas";
  const disagrees =
    preset !== "custom" &&
    (["auth", "api", "email", "analytics"] as const).some(
      (key) => config[key] !== undefined && config[key] !== presetDefault,
    );
  const effectivePreset = disagrees ? "custom" : preset;

  return {
    name: config.name,
    runtime: config.runtime,
    mode: config.mode,
    framework: config.framework,
    billing: config.billing,
    features: config.features,
    database: config.database,
    databaseWasExplicit: true,
    apps: config.apps,
    preset: effectivePreset,
    cache: config.cache ?? "none",
    deploy: config.deploy ?? "none",
    withAuth: effective.auth,
    withApi: effective.api,
    withEmail: effective.email,
    withAnalytics: effective.analytics,
    withAgent: config.agent === true,
    withI18n: config.i18n === true,
    withPdf: config.pdf === true,
    withMessaging: config.messaging === true,
    withStorage: config.storage === true,
    withNotifications: config.notifications === true,
    featureFlags: config.featureFlags === "posthog" ? "posthog" : undefined,
    withJobs: config.jobs === true,
  } as CreateResolutionInput;
}

/**
 * Run the production chain for one corner: `resolveCreateConfig` ->
 * `buildProjectGenerationPlan` -> renderers. The legacy `generateProjectFiles`
 * dispatcher has no production caller; testing it let the matrix pass on output
 * that create never emits.
 */
function cornerFor(config: ProjectConfig): GeneratedCorner {
  const key = JSON.stringify(config);
  const cached = generatedByConfig.get(key);
  if (cached) return cached;
  const resolution = resolveCreateConfig(resolutionInputFor(config));
  if (!resolution.ok) {
    throw new Error(
      `Matrix corner is not production-valid (${resolution.reason}): ${resolution.message}`,
    );
  }
  const plan = buildProjectGenerationPlan(resolution.resolvedConfig, {
    desiredConfig: resolution.desiredConfig,
  });
  const generated: GeneratedCorner = {
    files: plan.files.map(({ physicalPath, content }) => ({ path: physicalPath, content })),
    plan,
  };
  generatedByConfig.set(key, generated);
  return generated;
}

function filesFor(config: ProjectConfig): TemplateFile[] {
  return cornerFor(config).files;
}

function posixNormalize(p: string): string {
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") {
      if (parts.length > 0 && parts.at(-1) !== "..") parts.pop();
      else parts.push("..");
    } else parts.push(seg);
  }
  return parts.join("/");
}

function dirOf(p: string): string {
  const i = p.lastIndexOf("/");
  return i === -1 ? "" : p.slice(0, i);
}

const IMPORT_RE = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

function importsOf(content: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(content)) !== null) out.push(m[1]);
  return out;
}

/**
 * Every emitted JS/TS module must parse. Templates are assembled as string
 * arrays, so nothing in the host build typechecks the OUTPUT; this catches the
 * class of breakage a `toContain` assertion cannot see - unbalanced quotes,
 * stray braces, a botched interpolation.
 */
function parseErrors(files: readonly TemplateFile[]): string[] {
  const broken: string[] = [];
  for (const file of files) {
    if (!PARSEABLE_EXT.test(file.path)) continue;
    const result = parseSync(file.path, file.content);
    if (result.errors.length > 0) {
      broken.push(`${file.path}: ${result.errors[0]?.message ?? "parse error"}`);
    }
  }
  return broken;
}

const CODE_EXT = /\.(ts|tsx)$/;
/** JS-family modules are emitted too: .mjs deploy scripts, .js Convex bootstrap files. */
const PARSEABLE_EXT = /\.(?:[cm]?[jt]sx?)$/;

/** Online billing providers, derived from the provider -> SDK package SSOT. */
const ONLINE_BILLING_PROVIDERS: readonly string[] = Object.keys(BILLING_PROVIDER_PACKAGES);

function packageScope(packageName: string): string | undefined {
  return packageName.startsWith("@")
    ? packageName.slice(0, packageName.indexOf("/") + 1)
    : undefined;
}

/**
 * Every SDK a provider can import, derived from the SSOT plus the version
 * catalog: a scoped provider owns all catalog packages in its scope (Paddle:
 * node-sdk + js, Polar: sdk + nextjs). A provider missing from the SSOT is a
 * hard failure, never "imports nothing".
 */
const BILLING_SDK_IMPORTS: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(BILLING_PROVIDER_PACKAGES).map(([provider, packageName]) => {
    const scope = packageScope(packageName);
    const packages = Object.keys(billingVersions).filter(
      (candidate) =>
        candidate === packageName || (scope !== undefined && candidate.startsWith(scope)),
    );
    if (!packages.includes(packageName)) {
      throw new Error(`Version catalog is missing the ${provider} SDK ${packageName}`);
    }
    return [provider, packages];
  }),
);

function billingSdkImports(provider: string): readonly string[] {
  const packages = BILLING_SDK_IMPORTS[provider];
  if (!packages) {
    throw new Error(
      `Unknown billing provider ${JSON.stringify(provider)}: add it to BILLING_PROVIDER_PACKAGES`,
    );
  }
  return packages;
}

/** Provider-owned file names: providers/<p>.ts, providers/<p>/, webhooks/<p>, <p>-panel.tsx. */
function providerModulePaths(files: TemplateFile[], provider: string): string[] {
  return files
    .filter((file) =>
      file.path
        .split("/")
        .some(
          (segment) =>
            segment === provider ||
            segment.startsWith(`${provider}.`) ||
            segment.startsWith(`${provider}-`),
        ),
    )
    .map((file) => file.path);
}

function providerSdkImporters(files: TemplateFile[], provider: string): string[] {
  const packages = billingSdkImports(provider);
  return files
    .filter((file) => CODE_EXT.test(file.path))
    .filter((file) =>
      importsOf(file.content).some((specifier) =>
        packages.some(
          (packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`),
        ),
      ),
    )
    .map((file) => file.path);
}

/**
 * Next.js App Router artifacts. Deliberately narrow: a TanStack project may
 * legitimately ship `packages/config/src/next.ts`, a `nextjs.json` tooling
 * preset, or an oRPC `middleware/auth.ts`, so a bare "next"/"middleware" match
 * would be a false positive.
 */
const NEXT_APP_ROUTER_ARTIFACT =
  /(?:^|\/)app\/(?:.*\/)?(?:route|page|layout|template|loading|error|global-error|not-found)\.(?:ts|tsx)$/;
const NEXT_CONFIG_ARTIFACT = /(?:^|\/)next\.config\.(?:ts|js|mjs|cjs)$/;
const NEXT_ROOT_MIDDLEWARE = /^(?:apps\/[^/]+\/)?(?:src\/)?middleware\.ts$/;

function nextOnlyArtifacts(files: TemplateFile[]): string[] {
  return files
    .filter(
      (file) =>
        NEXT_APP_ROUTER_ARTIFACT.test(file.path) ||
        NEXT_CONFIG_ARTIFACT.test(file.path) ||
        NEXT_ROOT_MIDDLEWARE.test(file.path),
    )
    .map((file) => file.path);
}

function parserExtension(path: string): string {
  if (path.endsWith(".d.ts")) return ".d.ts";
  const basename = path.slice(path.lastIndexOf("/") + 1);
  const dot = basename.lastIndexOf(".");
  return dot === -1 ? ".ts" : basename.slice(dot);
}

function emittedModuleCandidates(target: string, typeOnly: boolean): string[] {
  const candidates = [target];
  if (target.endsWith(".js")) {
    const sourceTarget = target.slice(0, -3);
    candidates.push(`${sourceTarget}.ts`, `${sourceTarget}.tsx`);
    if (typeOnly) candidates.push(`${sourceTarget}.d.ts`);
    return candidates;
  }

  if (!/\.(?:d\.ts|[cm]?[jt]sx?|css|json)$/.test(target)) {
    const extensions = typeOnly ? [".ts", ".tsx", ".d.ts", ".js"] : [".ts", ".tsx", ".js"];
    for (const extension of extensions) candidates.push(`${target}${extension}`);
    for (const extension of extensions) candidates.push(`${target}/index${extension}`);
  }
  return candidates;
}

function unresolvedRelativeImports(files: TemplateFile[]): string[] {
  const byPath = new Map(files.map((file) => [file.path, file.content]));
  const toolGenerated = (specifier: string) => specifier.endsWith("routeTree.gen");
  const unresolved: string[] = [];

  for (const file of files) {
    if (!CODE_EXT.test(file.path)) continue;
    const references = parseFile(file.content, parserExtension(file.path)).importReferences;
    for (const reference of references) {
      const rawSpecifier = reference.specifier;
      if (!rawSpecifier.startsWith(".")) continue;
      const specifier = rawSpecifier.split("?")[0];
      const resolved = posixNormalize(`${dirOf(file.path)}/${specifier}`);
      if (toolGenerated(resolved)) continue;
      const typeOnly = reference.typeOnly || file.path.endsWith(".d.ts");
      const candidates = emittedModuleCandidates(resolved, typeOnly);
      if (!candidates.some((candidate) => byPath.has(candidate))) {
        unresolved.push(`${file.path} -> ${rawSpecifier}`);
      }
    }
  }
  return unresolved;
}

function aliasRootForFile(path: string, config: ProjectConfig): string | undefined {
  if (config.mode === "monorepo") {
    if (path.startsWith("apps/web/")) return "apps/web/src";
    if (path.startsWith("apps/mobile/")) return "apps/mobile/src";
    if (path.startsWith("apps/desktop/src/renderer/")) return "apps/desktop/src/renderer";
    return undefined;
  }
  if (config.apps.includes("mobile")) {
    return path.startsWith("src/") || path.startsWith("app/") ? "src" : undefined;
  }
  return path.startsWith("src/") ? "src" : undefined;
}

/**
 * Resolve every `@/` import against the emitted tree and report how many were
 * actually examined. The count matters: a broken alias-root mapping would make
 * the scan silently check nothing while still returning no unresolved imports.
 */
function aliasImportScan(
  files: TemplateFile[],
  config: ProjectConfig,
): { unresolved: string[]; examined: number } {
  const byPath = new Map(files.map((file) => [file.path, file.content]));
  const unresolved: string[] = [];
  let examined = 0;

  for (const f of files) {
    if (!CODE_EXT.test(f.path)) continue;
    const root = aliasRootForFile(f.path, config);
    if (!root) continue;
    for (const spec of importsOf(f.content)) {
      if (!spec.startsWith("@/")) continue;
      examined += 1;
      // Vite's asset query changes the imported value, not the source file.
      const target = `${root}/${spec.slice(2).replace(/\?(?:url|raw)$/, "")}`;
      const candidates = [
        target,
        `${target}.ts`,
        `${target}.tsx`,
        `${target}.css`,
        `${target}/index.ts`,
        `${target}/index.tsx`,
        // ESM specifiers write `.js` for a `.ts` source.
        target.replace(/\.js$/, ".ts"),
        target.replace(/\.js$/, ".tsx"),
      ];
      if (!candidates.some((candidate) => byPath.has(candidate))) {
        unresolved.push(`${f.path} -> ${spec}`);
      }
    }
  }
  return { unresolved, examined };
}

describe("generation matrix — structural invariants across every mode/framework/database corner", () => {
  for (const { label, config, maximal } of CORNERS) {
    describe(label, () => {
      const files = filesFor(config);
      const byPath = new Map(files.map((f) => [f.path, f.content]));

      it("emits files", () => {
        expect(files.length).toBeGreaterThan(10);
      });

      it("maximal corner emits every capability family", () => {
        if (!maximal) return;
        const paths = files.map((file) => file.path);
        const unexercised = MAXIMAL_CAPABILITY_FIELDS.filter(
          (capability) => !MAXIMAL_CAPABILITY_MARKERS[capability].selected(config),
        );
        // The maximal config is supposed to select every capability the guard
        // knows about; otherwise the marker silently guards nothing.
        expect(unexercised).toEqual([]);
        const missing = MAXIMAL_CAPABILITY_FIELDS.filter(
          (capability) =>
            MAXIMAL_CAPABILITY_MARKERS[capability].selected(config) &&
            !paths.some((path) => MAXIMAL_CAPABILITY_MARKERS[capability].pattern.test(path)),
        );
        expect(missing).toEqual([]);
      });

      it("pins the eve undici override exactly when Agent is enabled", () => {
        const manifest = JSON.parse(byPath.get("package.json") ?? "{}") as {
          overrides?: Record<string, string>;
        };
        if (config.features?.includes("agent")) {
          expect(manifest.overrides?.["undici"]).toBe(dependencyOverrides["undici"]);
        } else {
          expect(manifest.overrides?.["undici"]).toBeUndefined();
        }
      });

      it("floors decode-uri-component exactly when mobile is enabled", () => {
        const manifest = JSON.parse(byPath.get("package.json") ?? "{}") as {
          overrides?: Record<string, string>;
        };
        if (config.apps?.includes("mobile")) {
          expect(manifest.overrides?.["decode-uri-component"]).toBe(
            dependencyOverrides["decode-uri-component"],
          );
        } else {
          expect(manifest.overrides?.["decode-uri-component"]).toBeUndefined();
        }
      });

      it("floors http-cache-semantics exactly when desktop is enabled", () => {
        const manifest = JSON.parse(byPath.get("package.json") ?? "{}") as {
          patchedDependencies?: Record<string, string>;
          overrides?: Record<string, string>;
        };
        const files = new Map(byPath);
        expect(files.has("patches/http-cache-semantics@4.3.0.patch")).toBe(false);
        expect(manifest.patchedDependencies?.["http-cache-semantics@4.3.0"]).toBeUndefined();
        if (config.apps?.includes("desktop")) {
          expect(manifest.overrides?.["http-cache-semantics"]).toBe(
            dependencyOverrides["http-cache-semantics"],
          );
        } else {
          expect(manifest.overrides?.["http-cache-semantics"]).toBeUndefined();
        }
      });

      it("every emitted TS/TSX/JS-family file parses", () => {
        expect(parseErrors(files)).toEqual([]);
      });

      it("every relative import resolves to an emitted file", () => {
        expect(unresolvedRelativeImports(files)).toEqual([]);
      });

      it("every @/ alias import resolves to an emitted file", () => {
        // `@/*` maps to the app's own src. TanStack Start projects imported
        // @/components/ui/* and @/lib/utils that were never generated (webUiFiles()
        // was only wired into the Next.js composer), so the whole app failed with
        // TS2307 — invisible until a real install + typecheck.
        const { unresolved, examined } = aliasImportScan(files, config);
        expect(unresolved).toEqual([]);
        // Without this, a broken alias-root mapping would make the invariant
        // check nothing and still pass.
        expect(examined, "alias scan examined no imports").toBeGreaterThan(0);
      });

      it("does not import the eve SDK unless the Agent capability is enabled", () => {
        const hasHarness = config.features.includes("agent");
        const harnessImporters = files
          .filter((f) => CODE_EXT.test(f.path))
          .filter((f) => importsOf(f.content).some((s) => s === "eve" || s.startsWith("eve/")))
          .map((f) => f.path);
        if (!hasHarness) {
          expect(harnessImporters).toEqual([]);
        }
      });

      it("TanStack Start apps contain no Next.js route handlers, config, or next imports", () => {
        if (config.framework !== "tanstack-start") return;
        expect(nextOnlyArtifacts(files)).toEqual([]);
        const nextImporters = files
          .filter((f) => CODE_EXT.test(f.path))
          .filter((f) => importsOf(f.content).some((s) => s === "next" || s.startsWith("next/")))
          .map((f) => f.path);
        expect(nextImporters).toEqual([]);
      });

      it("every ambient type declared in a package tsconfig is an actual dependency", () => {
        // `types: ["node"]` without a matching @types/node dependency fails the
        // generated typecheck with TS2688 — invisible to the host build, and only
        // surfaced by a real `bun install` + `turbo run typecheck`.
        const problems: string[] = [];
        // A type reference resolves either through @types/<name> or through a
        // package that ships its own declarations (bun-types, vite/client,
        // expo/types). Both candidates are accepted; neither being declared is
        // the failure.
        const requiredPackages = (typeName: string): string[] => {
          const [head, second] = typeName.split("/");
          if (head === undefined || head === "") return [];
          if (head.startsWith("@") && second !== undefined) {
            // Scoped references resolve to the package itself or the flattened
            // @types/scope__name convention.
            return [`${head}/${second}`, `@types/${head.slice(1)}__${second}`];
          }
          return [`@types/${head}`, head];
        };

        for (const f of files) {
          if (f.path !== "tsconfig.json" && !f.path.endsWith("/tsconfig.json")) continue;
          const dir = dirOf(f.path);
          const manifestPath = dir === "" ? "package.json" : `${dir}/package.json`;
          const manifest = byPath.get(manifestPath);
          if (!manifest) continue;

          let tsconfig: { compilerOptions?: { types?: unknown } };
          try {
            // tsconfig is JSONC; a real parse error must fail the invariant, not
            // silently skip the file.
            tsconfig = Bun.JSONC.parse(f.content) as typeof tsconfig;
          } catch (error) {
            problems.push(
              `${f.path}: malformed tsconfig JSON (${error instanceof Error ? error.message : String(error)})`,
            );
            continue;
          }
          let pkg: {
            dependencies?: Record<string, string>;
            devDependencies?: Record<string, string>;
          };
          try {
            pkg = JSON.parse(manifest) as typeof pkg;
          } catch (error) {
            problems.push(
              `${manifestPath}: malformed package manifest (${error instanceof Error ? error.message : String(error)})`,
            );
            continue;
          }

          const types = tsconfig.compilerOptions?.types;
          if (types === undefined) continue;
          if (!Array.isArray(types)) {
            problems.push(`${f.path}: compilerOptions.types must be an array`);
            continue;
          }
          const deps = { ...pkg.dependencies, ...pkg.devDependencies };
          for (const t of types as string[]) {
            const candidates = requiredPackages(t);
            if (!candidates.some((candidate) => deps[candidate])) {
              problems.push(
                `${dir || "."} declares types:["${t}"] but depends on none of ${candidates.join(", ")}`,
              );
            }
          }
        }
        expect(problems).toEqual([]);
      });

      it("does not emit or import billing provider code for unselected providers", () => {
        const notSelected = ONLINE_BILLING_PROVIDERS.filter(
          (provider) => !config.billing.includes(provider),
        );
        for (const provider of notSelected) {
          expect(
            providerModulePaths(files, provider),
            `unselected ${provider} modules leaked`,
          ).toEqual([]);
          expect(
            providerSdkImporters(files, provider),
            `unselected ${provider} SDK imported`,
          ).toEqual([]);
        }
      });
    });
  }

  it("capability markers do not match a capability-free corner", () => {
    // Negative control for the marker map: a marker that matches even when the
    // capability is unselected would keep "maximal emits every family" green
    // after the renderer dropped that family.
    const paths = filesFor(
      cfg({
        preset: "frontend",
        database: "none",
        auth: false,
        api: false,
        email: false,
        analytics: false,
      } as Partial<ProjectConfig>),
    ).map((file) => file.path);
    const falsePositives = MAXIMAL_CAPABILITY_FIELDS.filter((capability) =>
      paths.some((path) => MAXIMAL_CAPABILITY_MARKERS[capability].pattern.test(path)),
    );
    expect(falsePositives).toEqual([]);
  });

  it("keeps hosted desktop Convex imports behind the application-owned client adapter", () => {
    const files = filesFor(cfg({ database: "convex", apps: ["web", "desktop"], messaging: true }));
    const route = files.find(
      ({ path }) => path === "apps/desktop/src/renderer/routes/messages.tsx",
    );
    const adapter = files.find(
      ({ path }) => path === "apps/desktop/src/renderer/adapters/messaging/convex.ts",
    );
    const queries = files.find(
      ({ path }) => path === "apps/desktop/src/renderer/features/messaging/queries.ts",
    );
    const mutations = files.find(
      ({ path }) => path === "apps/desktop/src/renderer/features/messaging/mutations.ts",
    );

    expect(route, "desktop messages route").toBeDefined();
    expect(adapter, "desktop messaging adapter").toBeDefined();
    expect(queries, "desktop messaging query adapter").toBeDefined();
    expect(mutations, "desktop messaging mutation adapter").toBeDefined();
    expect(route?.content).not.toContain("convex/react");
    expect(route?.content).not.toContain("convex/_generated/api");
    expect(route?.content).not.toMatch(/from ["']\.\.\/\.\.\/\.\.\//);
    expect(route?.content).toContain('from "@/features/messaging/screen"');
    for (const dataAdapter of [queries, mutations]) {
      expect(dataAdapter?.content).toContain('from "convex/react"');
      expect(dataAdapter?.content).toContain("convex/_generated/api");
      expect(dataAdapter?.content).not.toContain("convex/server");
    }
    expect(mutations?.content).toContain('from "@/adapters/messaging/convex"');
    expect(adapter?.content).toContain("desktopBridgeFetch");
    expect(adapter?.content).not.toContain("convex/react");
    expect(adapter?.content).not.toContain("convex/_generated");
    expect(adapter?.content).not.toContain("convex/server");
  });

  it("fails closed when an imported Convex runtime bootstrap is missing", () => {
    const files = filesFor(cfg({ database: "convex", billing: ["stripe"], apps: ["web"] })).filter(
      ({ path }) => path !== "convex/_generated/api.js",
    );
    const unresolved = unresolvedRelativeImports(files);

    expect(unresolved.some((entry) => entry.endsWith(" -> ./_generated/api"))).toBe(true);
  });

  it(".env.local never invents third-party credentials", () => {
    // A generated value would satisfy every webhook's
    // `secret.startsWith("REPLACE_WITH")` guard, so the clear 400 "not configured"
    // path would never fire and the user would debug an opaque 403 instead.
    const vendorKeys = [
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
      "CHARGILY_API_KEY",
      "CHARGILY_SECRET_KEY",
      "PADDLE_API_KEY",
      "PADDLE_WEBHOOK_SECRET",
      "POLAR_ACCESS_TOKEN",
      "POLAR_WEBHOOK_SECRET",
      "RESEND_API_KEY",
    ];

    let declaredSelfIssued = 0;
    for (const { label, config } of CORNERS) {
      const { files: cornerFiles, plan } = cornerFor(config);
      const envLocal = cornerFiles.find((f) => f.path === ".env.local")?.content ?? "";
      if (!envLocal) continue;
      for (const key of vendorKeys) {
        const match = new RegExp(`^${key}=(.*)$`, "m").exec(envLocal);
        if (!match) continue;
        expect(match[1], `${label}: ${key} must stay a placeholder`).toMatch(
          /^(REPLACE_WITH|pk_test_REPLACE|pdl_ntf_REPLACE|phc_REPLACE)/,
        );
      }
      // The plan never materializes secrets: a self-issued value stays a
      // placeholder and the minting operation is declared for the
      // post-verification materialization step. A real-looking value here would
      // be an invented credential.
      const selfIssuedKeys = [
        "BETTER_AUTH_SECRET",
        "POSTGRES_PASSWORD",
        "NOTIFICATION_TOKEN_ENCRYPTION_KEY",
        "HARNESS_INTERNAL_AUTH_SECRET",
      ];
      for (const key of selfIssuedKeys) {
        const value = new RegExp(`^${key}=(.*)$`, "m").exec(envLocal)?.[1];
        if (!value) continue;
        declaredSelfIssued += 1;
        expect(value, `${label}: ${key} must be a plan placeholder`).toStartWith("REPLACE_WITH");
        expect(
          plan.secrets.some(
            (operation) =>
              operation.kind === "generate-self-issued" && operation.environmentKey === key,
          ),
          `${label}: ${key} must be declared as a self-issued secret operation`,
        ).toBe(true);
      }
    }
    expect(declaredSelfIssued, "no corner emitted a self-issued secret").toBeGreaterThan(0);
  });

  it("@/ alias scan flags a missing module (negative control)", () => {
    const synthetic: TemplateFile[] = [
      {
        path: "apps/web/src/control.ts",
        content: 'import { missing } from "@/definitely-not-emitted";',
      },
    ];
    const { unresolved, examined } = aliasImportScan(synthetic, cfg({}));
    expect(examined).toBe(1);
    expect(unresolved).toEqual(["apps/web/src/control.ts -> @/definitely-not-emitted"]);
  });

  it("Next-only artifact detector matches route shapes and ignores look-alikes", () => {
    const synthetic: TemplateFile[] = [
      { path: "apps/web/src/app/dashboard/page.tsx", content: "" },
      { path: "apps/web/src/app/api/health/route.ts", content: "" },
      { path: "apps/web/next.config.ts", content: "" },
      { path: "apps/web/src/middleware.ts", content: "" },
      // Legitimate in a TanStack project: config entrypoint, tooling preset,
      // and an oRPC middleware module.
      { path: "packages/config/src/next.ts", content: "" },
      { path: "packages/typescript-config/nextjs.json", content: "" },
      { path: "packages/api/src/middleware/auth.ts", content: "" },
    ];
    expect(nextOnlyArtifacts(synthetic)).toEqual([
      "apps/web/src/app/dashboard/page.tsx",
      "apps/web/src/app/api/health/route.ts",
      "apps/web/next.config.ts",
      "apps/web/src/middleware.ts",
    ]);
  });
});

const PRODUCTION_INPUT_BASE: CreateResolutionInput = {
  name: "production-path",
  runtime: "bun",
  mode: "monorepo",
  framework: "nextjs",
  billing: [],
  features: [],
  database: "postgres",
  databaseWasExplicit: true,
  apps: ["web"],
  preset: "saas",
  cache: "none",
  deploy: "none",
};

/**
 * The corner matrix above already follows the production chain through
 * `resolveCreateConfig`. These corners additionally pin representative
 * fully-resolved inputs (messaging, jobs, storage, PDF, notifications) and
 * re-check the structural invariants on the resulting plan.
 */
const PRODUCTION_CORNERS: ReadonlyArray<{ label: string; input: CreateResolutionInput }> = [
  {
    label: "monorepo/nextjs/postgres",
    input: { ...PRODUCTION_INPUT_BASE, billing: ["stripe"], withMessaging: true, withJobs: true },
  },
  {
    label: "monorepo/tanstack-start/convex",
    input: {
      ...PRODUCTION_INPUT_BASE,
      framework: "tanstack-start",
      database: "convex",
      billing: ["polar"],
      withMessaging: true,
      withStorage: true,
    },
  },
  {
    label: "single/nextjs/postgres",
    input: { ...PRODUCTION_INPUT_BASE, mode: "single", billing: ["stripe"], withPdf: true },
  },
  {
    label: "single/tanstack-start/convex",
    input: {
      ...PRODUCTION_INPUT_BASE,
      mode: "single",
      framework: "tanstack-start",
      database: "convex",
      runtime: "node",
      billing: ["paddle"],
      withNotifications: true,
    },
  },
];

describe("production create path", () => {
  for (const { label, input } of PRODUCTION_CORNERS) {
    it(`${label} resolves, compiles a plan, and keeps the structural invariants`, () => {
      const resolution = resolveCreateConfig(input);
      expect(resolution.ok, resolution.ok ? "" : resolution.message).toBe(true);
      if (!resolution.ok) return;

      const plan = buildProjectGenerationPlan(resolution.resolvedConfig, {
        desiredConfig: resolution.desiredConfig,
      });
      const files: TemplateFile[] = plan.files.map(({ physicalPath, content }) => ({
        path: physicalPath,
        content,
      }));

      expect(plan.projectConfigHash).toMatch(/^[a-f0-9]{64}$/);
      expect(plan.planHash).toMatch(/^[a-f0-9]{64}$/);
      expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
      expect(files.length).toBeGreaterThan(10);
      expect(unresolvedRelativeImports(files)).toEqual([]);
      const alias = aliasImportScan(files, resolution.config);
      expect(alias.unresolved).toEqual([]);
      expect(alias.examined, "alias scan examined no imports").toBeGreaterThan(0);

      expect(parseErrors(files)).toEqual([]);
    });
  }

  it("documents that multiple global billing providers are not production-valid", () => {
    // The matrix splits multi-global billing into per-provider corners (and the
    // maximal corners keep one global provider), but create must reject more
    // than one of Stripe/Paddle/Polar.
    const resolution = resolveCreateConfig({
      ...PRODUCTION_INPUT_BASE,
      billing: ["stripe", "paddle", "polar"],
    });
    expect(resolution.ok).toBe(false);
    if (!resolution.ok) expect(resolution.reason).toBe("addon-combination-invalid");
  });
});
