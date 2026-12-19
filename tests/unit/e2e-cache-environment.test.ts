import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  parseSync,
  Visitor,
  type BlockStatement,
  type CallExpression,
  type ForOfStatement,
} from "oxc-parser";
import { z } from "zod";
import { projectConfigSchema } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import {
  serverRuntimeContent,
  serverSchemaContent,
} from "../../src/templates/packages/config-content.js";

type SchemaField = { safeParse(value: unknown): { success: boolean; data?: unknown } };

function loadUpstashSchemas(hasCache: boolean): {
  UPSTASH_REDIS_REST_URL: SchemaField;
  UPSTASH_REDIS_REST_TOKEN: SchemaField;
} {
  const source = serverSchemaContent({
    database: "none",
    hasEmail: false,
    hasCache,
    hasNotifications: false,
    hasHarness: false,
  })
    .replace(/^import .*;\r?\n/gm, "")
    .replace(/^export /gm, "");
  const javascript = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
  return new Function("z", `${javascript}; return serverSchema;`)(z) as {
    UPSTASH_REDIS_REST_URL: SchemaField;
    UPSTASH_REDIS_REST_TOKEN: SchemaField;
  };
}

describe("cache-enabled production E2E configuration", () => {
  test("keeps vendor placeholders and strict generated runtime configuration", () => {
    const files = generateProjectFiles(
      projectConfigSchema.parse({
        name: "cache-e2e-regression",
        runtime: "bun",
        mode: "monorepo",
        framework: "nextjs",
        database: "postgres",
        apps: ["web"],
        preset: "custom",
        cache: "redis",
        deploy: "none",
        auth: true,
        api: true,
        email: false,
        analytics: false,
        agent: false,
        i18n: false,
        pdf: false,
        billing: [],
        features: [],
        messaging: false,
        storage: false,
        notifications: false,
        featureFlags: "none",
        jobs: false,
      }),
      { dryRun: true },
    );
    const local = files.find(({ path }) => path === ".env.local")?.content ?? "";
    const example = files.find(({ path }) => path === ".env.example")?.content ?? "";
    const serverSchema =
      files.find(({ path }) => path === "packages/config/src/server-schema.ts")?.content ?? "";

    expect(local).toContain("UPSTASH_REDIS_REST_URL=REPLACE_WITH_UPSTASH_REDIS_REST_URL");
    expect(local).toContain("UPSTASH_REDIS_REST_TOKEN=REPLACE_WITH_UPSTASH_REDIS_REST_TOKEN");
    expect(example).toContain("UPSTASH_REDIS_REST_URL=REPLACE_WITH_UPSTASH_REDIS_REST_URL");
    expect(serverSchema).toContain("UPSTASH_REDIS_REST_URL: z.string().max(2_048).url()");
    expect(serverSchema).toContain("UPSTASH_REDIS_REST_TOKEN: z.string().min(1).max(4_096)");
    expect(serverSchema).toContain('!value.startsWith("REPLACE_WITH")');

    expect(z.string().url().safeParse("REPLACE_WITH_UPSTASH_REDIS_REST_URL").success).toBe(false);
  });

  test("requires auth env only when auth or feature flags can read it", () => {
    const base = {
      database: "none" as const,
      hasEmail: false,
      hasCache: false,
      hasNotifications: false,
    };
    const noAuthSchema = serverSchemaContent({ ...base, hasAuth: false, hasFeatureFlags: false });
    const noAuthRuntime = serverRuntimeContent({ ...base, hasAuth: false, hasFeatureFlags: false });
    expect(noAuthSchema).not.toContain("BETTER_AUTH_SECRET");
    expect(noAuthSchema).not.toContain("BETTER_AUTH_URL");
    expect(noAuthRuntime).not.toContain("BETTER_AUTH_SECRET");
    expect(noAuthRuntime).not.toContain("BETTER_AUTH_URL");

    const flagsOnlySchema = serverSchemaContent({ ...base, hasAuth: false, hasFeatureFlags: true });
    expect(flagsOnlySchema).toContain("BETTER_AUTH_SECRET");
    expect(flagsOnlySchema).not.toContain("BETTER_AUTH_URL");

    const authSchema = serverSchemaContent({ ...base, hasAuth: true, hasFeatureFlags: false });
    expect(authSchema).toContain("BETTER_AUTH_SECRET");
    expect(authSchema).toContain("BETTER_AUTH_URL");
  });

  test("treats placeholders as absent only when the cache package is not selected", () => {
    const optional = loadUpstashSchemas(false);
    const placeholderUrl = optional.UPSTASH_REDIS_REST_URL.safeParse(
      "REPLACE_WITH_UPSTASH_REDIS_REST_URL",
    );
    const placeholderToken = optional.UPSTASH_REDIS_REST_TOKEN.safeParse(
      "REPLACE_WITH_UPSTASH_REDIS_REST_TOKEN",
    );
    expect(placeholderUrl).toMatchObject({ success: true, data: undefined });
    expect(placeholderToken).toMatchObject({ success: true, data: undefined });
    expect(optional.UPSTASH_REDIS_REST_URL.safeParse("https://redis.example.test")).toMatchObject({
      success: true,
      data: "https://redis.example.test",
    });
    expect(optional.UPSTASH_REDIS_REST_TOKEN.safeParse("configured-token")).toMatchObject({
      success: true,
      data: "configured-token",
    });

    const required = loadUpstashSchemas(true);
    expect(
      required.UPSTASH_REDIS_REST_URL.safeParse("REPLACE_WITH_UPSTASH_REDIS_REST_URL").success,
    ).toBe(false);
    expect(
      required.UPSTASH_REDIS_REST_TOKEN.safeParse("REPLACE_WITH_UPSTASH_REDIS_REST_TOKEN").success,
    ).toBe(false);
    expect(required.UPSTASH_REDIS_REST_TOKEN.safeParse(" token-with-spaces ").success).toBe(false);
  });

  test("raw monorepo and single schemas inline placeholder normalization", () => {
    for (const mode of ["monorepo", "single"] as const) {
      const files = generateProjectFiles(
        projectConfigSchema.parse({
          name: `frontend-${mode}`,
          runtime: "bun",
          mode,
          framework: "nextjs",
          database: "none",
          apps: ["web"],
          preset: "frontend",
          cache: "none",
          deploy: "none",
          auth: false,
          api: false,
          email: false,
          analytics: false,
          agent: false,
          i18n: false,
          pdf: false,
          billing: [],
          features: [],
          messaging: false,
          storage: false,
          notifications: false,
          featureFlags: "none",
          jobs: false,
        }),
        { dryRun: true },
      );
      const path =
        mode === "monorepo"
          ? "packages/config/src/server-schema.ts"
          : "src/lib/env/server-schema.ts";
      const schema = files.find((file) => file.path === path)?.content;
      expect(schema, mode).toBeDefined();
      expect(schema, mode).toContain("UPSTASH_REDIS_REST_URL: z.preprocess(");
      expect(schema, mode).not.toContain("unconfiguredUpstashValue");
    }
  });

  test("injects inert cache values and isolated PostgreSQL only into custom-heavy", () => {
    const harness = readFileSync(
      resolve(import.meta.dir, "../integration/e2e-build.test.ts"),
      "utf8",
    );
    const url = harness.match(/UPSTASH_REDIS_REST_URL: "([^"]+)"/)?.[1] ?? "";
    const token = harness.match(/UPSTASH_REDIS_REST_TOKEN: "([^"]+)"/)?.[1] ?? "";
    const parsed = parseSync("e2e-build.test.ts", harness);
    expect(parsed.errors).toEqual([]);
    const callbacks: BlockStatement[] = [];
    const creations: CallExpression[] = [];
    const providerLoops: ForOfStatement[] = [];
    new Visitor({
      CallExpression(node) {
        if (node.callee.type !== "Identifier") return;
        if (node.callee.name === "createProject") creations.push(node);
        const callback = node.arguments[1];
        if (
          node.callee.name === "it" &&
          (callback?.type === "ArrowFunctionExpression" ||
            callback?.type === "FunctionExpression") &&
          callback.body.type === "BlockStatement"
        ) {
          callbacks.push(callback.body);
        }
      },
      ForOfStatement(node) {
        if (
          node.left.type === "VariableDeclaration" &&
          node.left.declarations.some(
            ({ id }) => id.type === "Identifier" && id.name === "provider",
          )
        ) {
          providerLoops.push(node);
        }
      },
    }).visit(parsed.program);
    const scenario = (name: string): string => {
      const matches = creations.filter(({ arguments: [argument] }) =>
        argument?.type === "Literal"
          ? argument.value === name
          : argument?.type === "TemplateLiteral" &&
            harness.slice(argument.start + 1, argument.end - 1) === name,
      );
      expect(matches, `one createProject call for ${name}`).toHaveLength(1);
      const creation = matches[0]!;
      const owners = callbacks.filter(
        (callback) => callback.start <= creation.start && callback.end >= creation.end,
      );
      expect(owners, `one test callback for ${name}`).toHaveLength(1);
      return harness.slice(owners[0]!.start, owners[0]!.end);
    };
    const customHeavy = scenario("custom-heavy");

    expect(z.string().url().safeParse(url).success).toBe(true);
    expect(new URL(url).hostname.endsWith(".invalid")).toBe(true);
    expect(token).toContain("NON_CREDENTIAL");
    expect(customHeavy).toContain("environmentOverrides: E2E_REDIS_ENVIRONMENT");
    expect(customHeavy).toContain("isolatedPostgres: true");
    expect(harness.match(/isolatedPostgres: true/g)).toHaveLength(1);
    expect(customHeavy).not.toContain(".env.local");
    expect(harness).toContain("await startIsolatedE2EPostgres()");
    expect(harness).toContain("await pushGeneratedPostgresSchema");
    expect(harness).toContain("await expectPostgresAuthenticationFailureIsFatal");
    expect(harness).toContain("await isolatedPostgres?.close()");
    expect(harness).toContain("...options.environmentOverrides");
    expect(providerLoops).toHaveLength(1);
    const providerLoop = providerLoops[0]!;
    const providers =
      providerLoop.right.type === "TSAsExpression"
        ? providerLoop.right.expression
        : providerLoop.right;
    expect(
      providers.type === "ArrayExpression"
        ? providers.elements.map((provider) =>
            provider?.type === "Literal" ? provider.value : undefined,
          )
        : [],
    ).toEqual(["stripe", "paddle", "polar"]);
    const billing = scenario("billing-${provider}");
    expect(harness.slice(providerLoop.body.start, providerLoop.body.end)).toContain(billing);
    expect(billing).toContain('"--billing"');
    expect(billing).toContain("`${provider},chargily,manual`");
    expect(billing).toContain('"--with-agent"');
    for (const name of ["smoke", "billing-${provider}", "multi-app"]) {
      const body = scenario(name);
      expect(body).toContain("stockNextLoopback: true");
      expect(body).not.toContain("environmentOverrides: E2E_REDIS_ENVIRONMENT");
      expect(body).not.toContain("isolatedPostgres: true");
    }
    expect(harness.match(/stockNextLoopback: true/g)).toHaveLength(3);
    expect(customHeavy).toContain("messagingBoundary: true");
    expect(customHeavy).not.toContain("stockNextLoopback: true");
    const bindIndex = harness.indexOf("await configureNextLoopbackStart(projectRoot)");
    const installIndex = harness.indexOf("const install = await runCommand(");
    expect(bindIndex).toBeGreaterThanOrEqual(0);
    expect(installIndex).toBeGreaterThanOrEqual(0);
    expect(bindIndex).toBeLessThan(installIndex);
    expect(harness).toMatch(/BUILD_TIMEOUT_MS,\s*production\.environment/);
    expect(harness).toContain("probeProductionOutput(projectRoot, label, production, options)");
    expect(harness).toMatch(
      /const running = spawnTracked\(\s*BUN_EXECUTABLE,\s*\["run", "start"\],\s*projectRoot,\s*production\.environment,\s*\);/,
    );
    expect(harness).toMatch(
      /const build = await runCommand\(\s*BUN_EXECUTABLE,\s*\["run", "build"\],\s*projectRoot,\s*BUILD_TIMEOUT_MS,\s*production\.environment,\s*\);/,
    );
    expect(harness).toMatch(
      /const rejectedBuild = await runCommand\(\s*BUN_EXECUTABLE,\s*\["run", "build"\],\s*projectRoot,\s*BUILD_TIMEOUT_MS,\s*production\.environment,\s*\);/,
    );
  });
});
