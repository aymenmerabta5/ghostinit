import { describe, expect, test } from "bun:test";
import type { ProjectMode } from "../../src/lib/addons.js";
import { billingFiles } from "../../src/templates/billing-generator.js";
import { billingCustomerRepositoryContent } from "../../src/templates/services/billing.js";

type CustomerInput = {
  email?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  name?: string;
  userId?: string;
};

type CustomerOutput = { id: string; providerCustomerId?: string };
type PaddleCustomer = {
  customData?: Record<string, unknown>;
  email?: string;
  id: string;
};
type ChargilyCustomer = {
  email?: string;
  id: string;
  metadata?: Record<string, unknown>;
};

const addons = {
  billing: { inUse: true },
  chargily: { inUse: true },
  nextjs: { inUse: true },
  paddle: { inUse: true },
  postgres: { inUse: true },
};

function customerSource(mode: ProjectMode, provider: "chargily" | "paddle"): string {
  const suffix = `/providers/${provider}/customer.ts`;
  const source = billingFiles(mode, "bun", addons as never).find(({ path }) =>
    path.endsWith(suffix),
  )?.content;
  if (!source) throw new Error(`${mode}: missing generated ${provider} customer adapter`);
  return source;
}

function executableSource(source: string): string {
  return new Bun.Transpiler({ loader: "ts" }).transformSync(
    // Imports may span several lines; strip each statement, not just its first line.
    source.replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, ""),
  );
}

function paddleHarness(mode: ProjectMode, candidates: PaddleCustomer[]) {
  let createdPayload: Record<string, unknown> | undefined;
  let createCalls = 0;
  const client = {
    customers: {
      list: () => ({ next: async () => candidates }),
      create: async (payload: Record<string, unknown>) => {
        createCalls += 1;
        createdPayload = payload;
        return { id: "ctm_created" };
      },
    },
  };
  const javascript = executableSource(customerSource(mode, "paddle"));
  const createCustomer = new Function(
    "getPaddleClient",
    "requirePaddleResponseString",
    `${javascript}; return createPaddleCustomer;`,
  )(
    async () => client,
    (value: unknown) => {
      if (typeof value !== "string" || !value) throw new Error("invalid provider id");
      return value;
    },
  ) as (config: unknown, input: CustomerInput) => Promise<CustomerOutput>;
  return {
    create: (input: CustomerInput) => createCustomer({}, input),
    createCalls: () => createCalls,
    createdPayload: () => createdPayload,
  };
}

function chargilyHarness(mode: ProjectMode, candidates: ChargilyCustomer[]) {
  let createdPayload: Record<string, unknown> | undefined;
  let createCalls = 0;
  const client = {
    listCustomers: async () => ({ data: candidates }),
    createCustomer: async (payload: Record<string, unknown>) => {
      createCalls += 1;
      createdPayload = payload;
      return { id: "customer_created" };
    },
  };
  const javascript = executableSource(customerSource(mode, "chargily"));
  const createCustomer = new Function(
    "ensureServerOnly",
    "getChargilyClient",
    "collectChargilyPages",
    "resolveChargilyConfig",
    `${javascript}; return createChargilyCustomer;`,
  )(
    () => undefined,
    () => client,
    async (firstPage: { data: ChargilyCustomer[] }) => firstPage.data,
    () => ({ apiKey: "test_key" }),
  ) as (input: CustomerInput, config?: unknown) => Promise<CustomerOutput>;
  return {
    create: (input: CustomerInput) => createCustomer(input),
    createCalls: () => createCalls,
    createdPayload: () => createdPayload,
  };
}

function customerRepositoryHarness(mode: ProjectMode) {
  const javascript = executableSource(billingCustomerRepositoryContent(mode, "postgres"));
  return (rows: {
    providerOwned?: Record<string, unknown> | null;
    actorOwned?: Record<string, unknown> | null;
    inserted?: Record<string, unknown> | null;
  }) => {
    const updates: Array<Record<string, unknown>> = [];
    const lookups = [rows.providerOwned ?? null, rows.actorOwned ?? null];
    const db = {
      query: { customers: { findFirst: async () => lookups.shift() ?? null } },
      insert: () => ({
        values: () => ({
          onConflictDoNothing: () => ({
            returning: async () => (rows.inserted ? [rows.inserted] : []),
          }),
        }),
      }),
      update: () => ({
        set: (value: Record<string, unknown>) => ({
          where: async () => {
            updates.push(value);
          },
        }),
      }),
    };
    const customers = {
      id: "customers.id",
      userId: "customers.userId",
      provider: "customers.provider",
      providerCustomerId: "customers.providerCustomerId",
      email: "customers.email",
    };
    const repository = new Function(
      "db",
      "customers",
      "and",
      "eq",
      `${javascript}; return billingCustomerRepository;`,
    )(
      db,
      customers,
      (...values: unknown[]) => values,
      (...values: unknown[]) => values,
    ) as {
      saveProviderCustomer(input: {
        actorId: string;
        provider: string;
        providerCustomerId: string;
        email?: string;
      }): Promise<string>;
    };
    return { repository, updates };
  };
}

function chargilyPaginationHarness() {
  const source = billingFiles("monorepo", "bun", {
    billing: { inUse: true },
    chargily: { inUse: true },
    nextjs: { inUse: true },
    postgres: { inUse: true },
  } as never).find(({ path }) => path.endsWith("/providers/chargily/client.ts"))?.content;
  if (!source) throw new Error("missing generated Chargily client");
  const javascript = executableSource(source);
  return new Function(
    "ChargilyClient",
    "randomUUID",
    `${javascript}; return collectChargilyPages;`,
  )(class {}, () => "generated_id") as (
    firstPage: {
      data: Array<{ id: string }>;
      first_page_url: string;
      next_page_url: string | null;
    },
    apiKey: string,
    label: string,
  ) => Promise<Array<{ id: string }>>;
}

describe("billing customer ownership reconciliation", () => {
  for (const mode of ["monorepo", "single"] as const) {
    test(`${mode} Paddle never lets email override a conflicting stable actor`, async () => {
      const harness = paddleHarness(mode, [
        {
          id: "ctm_other",
          email: "shared@example.test",
          customData: { userId: "actor_other" },
        },
      ]);
      await expect(
        harness.create({ email: "shared@example.test", userId: "actor_current" }),
      ).rejects.toThrow("PADDLE_CUSTOMER_OWNER_CONFLICT");
      expect(harness.createCalls()).toBe(0);
    });

    test(`${mode} Chargily never lets email override a conflicting stable actor`, async () => {
      const harness = chargilyHarness(mode, [
        {
          id: "customer_other",
          email: "shared@example.test",
          metadata: { userId: "actor_other" },
        },
      ]);
      await expect(
        harness.create({ email: "shared@example.test", userId: "actor_current" }),
      ).rejects.toThrow("CHARGILY_CUSTOMER_OWNER_CONFLICT");
      expect(harness.createCalls()).toBe(0);
    });

    test(`${mode} Postgres customer repository reports an owner conflict, not a unique violation`, async () => {
      const { repository } = customerRepositoryHarness(mode)({
        providerOwned: {
          id: "row_1",
          userId: "actor_other",
          providerCustomerId: "cus_1",
          email: null,
        },
      });
      await expect(
        repository.saveProviderCustomer({
          actorId: "actor_current",
          provider: "stripe",
          providerCustomerId: "cus_1",
          email: "actor@example.test",
        }),
      ).rejects.toThrow("CUSTOMER_OWNER_CONFLICT");
    });

    test(`${mode} Postgres customer repository keeps the provider-owned mapping for its actor`, async () => {
      const { repository, updates } = customerRepositoryHarness(mode)({
        providerOwned: {
          id: "row_1",
          userId: "actor_current",
          providerCustomerId: "cus_1",
          email: null,
        },
      });
      await expect(
        repository.saveProviderCustomer({
          actorId: "actor_current",
          provider: "stripe",
          providerCustomerId: "cus_1",
          email: "actor@example.test",
        }),
      ).resolves.toBe("cus_1");
      expect(updates).toEqual([{ email: "actor@example.test", updatedAt: expect.any(Date) }]);
    });

    test(`${mode} Postgres customer repository keeps the actor mapping when the provider id rotates`, async () => {
      const { repository } = customerRepositoryHarness(mode)({
        providerOwned: null,
        inserted: null,
        actorOwned: {
          id: "row_2",
          userId: "actor_current",
          providerCustomerId: "cus_old",
          email: null,
        },
      });
      await expect(
        repository.saveProviderCustomer({
          actorId: "actor_current",
          provider: "stripe",
          providerCustomerId: "cus_new",
          email: "actor@example.test",
        }),
      ).resolves.toBe("cus_old");
    });

    for (const provider of ["paddle", "chargily"] as const) {
      test(`${mode} ${provider} fails closed for an email-only legacy customer`, async () => {
        const harness =
          provider === "paddle"
            ? paddleHarness(mode, [{ id: "legacy", email: "legacy@example.test" }])
            : chargilyHarness(mode, [{ id: "legacy", email: "legacy@example.test" }]);
        await expect(
          harness.create({ email: "legacy@example.test", userId: "actor_current" }),
        ).rejects.toThrow("CUSTOMER_OWNER_UNVERIFIED");
        expect(harness.createCalls()).toBe(0);
      });
    }

    test(`${mode} Paddle reuses only the exact actor and emits canonical ownership`, async () => {
      const owned = paddleHarness(mode, [
        {
          id: "ctm_owned",
          email: "owner@example.test",
          customData: { userId: "actor_current" },
        },
      ]);
      await expect(
        owned.create({ email: "owner@example.test", userId: "actor_current" }),
      ).resolves.toEqual({ id: "ctm_owned", providerCustomerId: "ctm_owned" });
      expect(owned.createCalls()).toBe(0);

      const fresh = paddleHarness(mode, []);
      await fresh.create({
        email: "new@example.test",
        metadata: { userId: "attacker_value" },
        userId: " actor_current ",
      });
      expect(fresh.createdPayload()?.customData).toMatchObject({ userId: "actor_current" });
    });

    test(`${mode} Chargily reconciliation follows every page and rejects foreign origins`, async () => {
      const collect = chargilyPaginationHarness();
      const originalFetch = globalThis.fetch;
      const fetched: string[] = [];
      try {
        globalThis.fetch = (async (input: RequestInfo | URL) => {
          fetched.push(String(input));
          return new Response(JSON.stringify({ data: [{ id: "second" }], next_page_url: null }), {
            status: 200,
          });
        }) as typeof fetch;
        const firstPage = {
          data: [{ id: "first" }],
          first_page_url: "https://pay.chargily.net/api/v2/customers?page=1",
          next_page_url: "https://pay.chargily.net/api/v2/customers?page=2",
        };
        await expect(collect(firstPage, "key", "customers")).resolves.toEqual([
          { id: "first" },
          { id: "second" },
        ]);
        expect(fetched).toEqual(["https://pay.chargily.net/api/v2/customers?page=2"]);
        await expect(
          collect(
            { ...firstPage, next_page_url: "https://evil.example/customers?page=2" },
            "key",
            "customers",
          ),
        ).rejects.toThrow("CHARGILY_PAGINATION_ORIGIN_INVALID");
        await expect(collect(firstPage, "", "customers")).rejects.toThrow(
          "CHARGILY_API_KEY_REQUIRED",
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    test(`${mode} Chargily reuses only the exact actor and emits canonical ownership`, async () => {
      const owned = chargilyHarness(mode, [
        {
          id: "customer_owned",
          email: "owner@example.test",
          metadata: { userId: "actor_current" },
        },
      ]);
      await expect(
        owned.create({ email: "owner@example.test", userId: "actor_current" }),
      ).resolves.toEqual({ id: "customer_owned", providerCustomerId: "customer_owned" });
      expect(owned.createCalls()).toBe(0);

      const fresh = chargilyHarness(mode, []);
      await fresh.create({
        email: "new@example.test",
        metadata: { userId: "attacker_value" },
        userId: " actor_current ",
      });
      expect(fresh.createdPayload()?.metadata).toMatchObject({ userId: "actor_current" });
    });
  }
});
