import { describe, it, expect } from "bun:test";
import { parseSync } from "oxc-parser";
import { databasePackage, startDatabaseFiles } from "../../src/templates/database";
import { convexDatabaseFiles, convexStartDatabaseFiles } from "../../src/templates/database/convex";
import { databaseComposerFiles } from "../../src/templates/modes/monorepo/database-composer";
import {
  serverDbIndexSingle,
  serverDbIndexSingleNone,
  serverDrizzleConfigSingle,
} from "../../src/templates/modes/single/server/db";

describe("database package template", () => {
  it("configures pool max and idleTimeoutMillis", () => {
    const files = databasePackage();
    const index = files.find((f) => f.path === "packages/database/src/index.ts")?.content ?? "";
    expect(index).toContain("max: env.DATABASE_POOL_SIZE ?? 20");
    expect(index).toContain("idleTimeoutMillis: 30000");
    expect(index).toContain("encodeURIComponent(user)");
    expect(index).toContain("encodeURIComponent(db)");
    expect(index).toContain("rejectConnectionStringTlsOverrides(connectionString)");
    expect(index).toContain('normalized.startsWith("ssl")');
    expect(index).toContain('normalized === "uselibpqcompat"');
  });

  it("enables ssl when DATABASE_SSL is true", () => {
    const files = databasePackage();
    const index = files.find((f) => f.path === "packages/database/src/index.ts")?.content ?? "";
    expect(index).toContain('env.DATABASE_SSL === "true"');
  });

  it("passes the application TLS policy to drizzle-kit migrations", () => {
    const files = databasePackage();
    const drizzle =
      files.find((f) => f.path === "packages/database/drizzle.config.ts")?.content ?? "";

    expect(drizzle).toContain('process.env.DATABASE_SSL === "true"');
    expect(drizzle).toContain("process.env.DATABASE_SSL_CA");
    expect(drizzle).toContain("rejectUnauthorized: true");
    expect(drizzle).toContain("rejectConnectionStringTlsOverrides(connectionString)");
    expect(drizzle).toContain("dbCredentials: sslCredentials()");
    expect(drizzle).toContain("host: parsed.hostname");
    expect(drizzle).toContain('database: decodeURIComponent(parsed.pathname.replace(/^\\//, ""))');
  });

  it("persists a generated Postgres password so the app can authenticate", () => {
    const script = startDatabaseFiles("portable-app")[0]?.content ?? "";

    expect(script).toContain('touch "$ENV_FILE"');
    expect(script).toContain("POSTGRES_PASSWORD=");
    expect(script).toContain('mv "$tmp_env" "$ENV_FILE"');
    expect(script).toContain(
      'echo "Generated random Postgres password and wrote POSTGRES_PASSWORD to $ENV_FILE" >&2',
    );
    expect(script).not.toContain(
      "Generated random Postgres password (store in .env.local POSTGRES_PASSWORD)",
    );
  });

  it("keeps single-mode Postgres TLS, credential encoding, and pool bounds in parity", () => {
    const index = serverDbIndexSingle();

    expect(index).toContain("encodeURIComponent(process.env.POSTGRES_PASSWORD ?? '')");
    expect(index).toContain("process.env.DATABASE_SSL === 'true'");
    expect(index).toContain("rejectUnauthorized: true");
    expect(index).toContain("DATABASE_SSL_CA");
    expect(index).toContain("idleTimeoutMillis: 30_000");
    expect(index).toContain("configuredPoolSize > 100");
    expect(index).toContain("rejectConnectionStringTlsOverrides(connectionString)");
    expect(index).toContain("normalized.startsWith('ssl')");
  });

  it("keeps single-mode drizzle-kit migrations on the application TLS policy", () => {
    const drizzle = serverDrizzleConfigSingle();

    expect(drizzle).toContain("process.env.DATABASE_SSL === 'true'");
    expect(drizzle).toContain("process.env.DATABASE_SSL_CA");
    expect(drizzle).toContain("rejectUnauthorized: true");
    expect(drizzle).toContain("rejectConnectionStringTlsOverrides(connectionString)");
    expect(drizzle).toContain("dbCredentials: sslCredentials()");
    expect(drizzle).toContain("host: parsed.hostname");
  });
});

describe("Convex database health", () => {
  it("executes a bounded deployment query and fails closed", () => {
    const files = convexDatabaseFiles("demo", "bun", "monorepo");
    const paths = files.map((entry) => entry.path);
    const health = files.find((entry) => entry.path === "convex/health.ts")?.content ?? "";
    const client =
      files.find((entry) => entry.path === "packages/database/src/index.ts")?.content ?? "";

    expect(paths).toContain("convex/health.ts");
    expect(health).toContain("export const check = query");
    expect(client).toContain('makeFunctionReference<"query"');
    expect(client).toContain('("health:check")');
    expect(client).toContain("HEALTH_CHECK_TIMEOUT_MS = 5_000");
    expect(client).toContain("Promise.race([operation, deadline])");
    expect(client).toContain("convexClient.query(deploymentHealthQuery, {})");
    expect(client).toContain("ok: isDeploymentHealthy(result)");
    expect(client).toContain("ok: false");
    expect(client).not.toContain("return { ok: true, url");
  });
});

describe("Convex auth lifecycle wiring", () => {
  it("only references post-composed messaging and identity tables when declared", () => {
    const withFeatures = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
      identity: true,
      messaging: true,
    });
    const auth = withFeatures.find((entry) => entry.path === "convex/auth.ts")?.content ?? "";

    expect(auth).toContain('import { purgeIdentityUserData } from "./identity/lifecycle";');
    expect(auth).toContain("await purgeIdentityUserData(ctx, existing._id);");
    expect(parseSync("convex/auth.ts", auth).errors).toEqual([]);
    for (const table of [
      "conversations",
      "conversationParticipants",
      "messages",
      "messageAttachments",
      "attachmentUploadIntents",
      "typingIndicators",
    ]) {
      expect(auth, table).toContain(`query("${table}")`);
    }

    const withoutFeatures = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
    });
    const plainAuth =
      withoutFeatures.find((entry) => entry.path === "convex/auth.ts")?.content ?? "";
    expect(plainAuth).not.toContain("purgeIdentityUserData");
    expect(plainAuth).not.toContain('query("conversations")');
  });

  it("registers auth routes through the component CORS router", () => {
    const files = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
    });
    const http = files.find((entry) => entry.path === "convex/http.ts")?.content ?? "";

    expect(http).toContain("authComponent.registerRoutes(http, createAuth, {");
    expect(http).toContain('allowedHeaders: ["Cookie", "Expo-Origin"]');
    expect(http).not.toContain('pathPrefix: "/api/auth/"');
  });

  it("requires CONVEX_SITE_URL instead of silently falling back to SITE_URL", () => {
    const files = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
    });
    const auth = files.find((entry) => entry.path === "convex/auth.ts")?.content ?? "";

    expect(auth).toContain('requireHttpOrigin("CONVEX_SITE_URL", requireEnv("CONVEX_SITE_URL"))');
    expect(auth).not.toContain("process.env.CONVEX_SITE_URL ?? siteUrl");
  });

  it("represents superAdmin and enforces it everywhere admin is enforced", () => {
    const files = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: true,
    });
    const schema = files.find((entry) => entry.path === "convex/schema.ts")?.content ?? "";
    const users = files.find((entry) => entry.path === "convex/users.ts")?.content ?? "";
    const lib = files.find((entry) => entry.path === "convex/lib/auth.ts")?.content ?? "";
    const posts = files.find((entry) => entry.path === "convex/posts.ts")?.content ?? "";

    expect(schema).toContain('v.literal("superAdmin")');
    expect(users).toContain('v.literal("superAdmin")');
    expect(lib).toContain("export function isAdminRole");
    expect(lib).toContain('role === "superAdmin"');
    expect(lib).toContain("if (!isAdminRole(actor.role))");
    expect(posts).not.toContain('actor.role !== "admin"');
    expect(posts).toContain("!isAdminRole(actor.role)");
  });
});

describe("Convex capability wiring", () => {
  it("owns messaging tables and lifecycle indexes in the schema renderer", () => {
    const withMessaging = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
      messaging: true,
    });
    const messagingSchema =
      withMessaging.find((entry) => entry.path === "convex/schema.ts")?.content ?? "";
    const auth = withMessaging.find((entry) => entry.path === "convex/auth.ts")?.content ?? "";

    expect(messagingSchema).toContain("conversations: defineTable");
    expect(messagingSchema).toContain('.index("by_senderId", ["senderId"])');
    expect(messagingSchema).toContain('.index("by_userId", ["userId"])');
    expect(auth).toContain('.withIndex("by_senderId"');
    expect(auth).toContain('.withIndex("by_userId"');

    const withoutMessaging = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
    });
    const plainSchema =
      withoutMessaging.find((entry) => entry.path === "convex/schema.ts")?.content ?? "";
    expect(plainSchema).not.toContain("conversations: defineTable");
  });

  it("revokes provider and identity sessions when an admin bans a user", () => {
    const withIdentity = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
      identity: true,
    });
    const users = withIdentity.find((entry) => entry.path === "convex/users.ts")?.content ?? "";
    expect(users).toContain("components.betterAuth.adapter.deleteMany");
    expect(users).toContain('model: "session"');
    expect(users).toContain('field: "userId", operator: "eq", value: target.authId');
    expect(users).toContain('.query("identitySessions")');

    const withoutIdentity = convexDatabaseFiles("demo", "bun", "monorepo", {
      auth: true,
      billing: false,
      posts: false,
    });
    const plainUsers =
      withoutIdentity.find((entry) => entry.path === "convex/users.ts")?.content ?? "";
    expect(plainUsers).toContain("components.betterAuth.adapter.deleteMany");
    expect(plainUsers).not.toContain('.query("identitySessions")');
  });

  it("prints the deployment env the Convex auth and email modules actually read", () => {
    const script = convexStartDatabaseFiles("demo", { email: true })[0]?.content ?? "";
    expect(script).toContain("convex env set TRUSTED_PROXY true");
    expect(script).toContain("convex env set RESEND_API_KEY");
    expect(script).toContain("convex env set EMAIL_FROM");

    const withoutEmail = convexStartDatabaseFiles("demo")[0]?.content ?? "";
    expect(withoutEmail).not.toContain("RESEND_API_KEY");
  });
});

describe("database=none contracts", () => {
  it("emits an import-compatible, fail-closed monorepo database without unsafe syntax", () => {
    const files = databaseComposerFiles("demo", "bun", undefined, "none");
    const emitted = files.map(({ content }) => content).join("\n");
    const disabled =
      files.find(({ path }) => path === "packages/database/src/disabled.ts")?.content ?? "";
    const index =
      files.find(({ path }) => path === "packages/database/src/index.ts")?.content ?? "";
    const schema =
      files.find(({ path }) => path === "packages/database/src/schema/index.ts")?.content ?? "";

    expect(emitted).not.toMatch(/:\s*any\b|\bas unknown as\b|@ts-ignore/);
    expect(disabled).toContain("readonly [property: string]: never");
    expect(disabled).toContain("return new Proxy");
    expect(disabled).toContain("database is disabled (--database none)");
    expect(index).toContain('export const db = disabledDatabaseValue("db")');
    expect(index).toContain("twoFactors");
    expect(index).not.toMatch(/\btwoFactor\b/);
    expect(schema).not.toMatch(/\btwoFactor\b/);
    for (const name of [
      "prices",
      "productRelations",
      "priceRelations",
      "subscriptionRelations",
      "checkoutRelations",
      "invoiceRelations",
      "licenseKeyRelations",
      "customerRelations",
    ]) {
      expect(index, name).toContain(name);
      expect(schema, name).toContain(name);
    }
    expect(index).toContain("organizationRoles");
    expect(schema).not.toContain('from "./auth.js"');
  });

  it("emits the same typed fail-closed client contract in single mode", () => {
    const content = serverDbIndexSingleNone();

    expect(content).not.toMatch(/:\s*any\b|\bas unknown as\b|@ts-ignore/);
    expect(content).toContain("readonly [property: string]: never");
    expect(content).toContain("new Proxy(disabledDatabaseTarget");
    expect(content).toContain("database is disabled (--database none)");
    expect(content).toContain("export const convexClient = null");
  });
});
