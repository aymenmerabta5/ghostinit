import { afterEach, describe, expect, it } from "bun:test";
import { webhookContent } from "../../src/templates/billing/webhooks/providers/index.js";

interface ActionCall {
  operation: string;
  input: Record<string, unknown>;
}

const ENVIRONMENT_KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "BETTER_AUTH_SECRET",
] as const;
const originalEnvironment = Object.fromEntries(
  ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]),
) as Record<(typeof ENVIRONMENT_KEYS)[number], string | undefined>;

afterEach(() => {
  for (const key of ENVIRONMENT_KEYS) {
    const value = originalEnvironment[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function handlerSource(): string {
  return webhookContent("stripe", "next", "monorepo", "convex")
    .content.split(/\r?\n/)
    .filter((line) => !line.startsWith("import "))
    .join("\n")
    .replace("export async function POST", "async function POST");
}

function loadHandler(options: {
  event: unknown;
  subscription: Record<string, unknown>;
  stateClaim: { providerStateVersion: number; userId: string } | null;
  calls: ActionCall[];
}): (request: Request) => Promise<Response> {
  const javascript = new Bun.Transpiler({ loader: "ts" }).transformSync(handlerSource());
  const action = async (_reference: unknown, value: unknown): Promise<unknown> => {
    const args = record(value, "Convex action arguments");
    const operation = args.operation;
    if (typeof operation !== "string") throw new Error("Convex operation is required");
    const input = record(args.input, "Convex action input");
    options.calls.push({ operation, input });
    if (operation === "claimWebhookEvent") return { status: "claimed", leaseToken: "lease_1" };
    if (operation === "claimProviderSubscriptionState") return options.stateClaim;
    return null;
  };
  const Stripe = class {
    readonly webhooks = { constructEventAsync: async () => options.event };
    readonly subscriptions = { retrieve: async () => options.subscription };
  };
  const logger = { error: () => undefined, info: () => undefined, warn: () => undefined };
  return new Function("Stripe", "convexClient", "api", "logger", `${javascript}; return POST;`)(
    Stripe,
    { action },
    { billingServer: { mutate: {} } },
    logger,
  ) as (request: Request) => Promise<Response>;
}

function request(provider: string): Request {
  process.env.STRIPE_SECRET_KEY = "sk_test_example";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_example";
  process.env.BETTER_AUTH_SECRET = "a".repeat(32);
  return new Request(`https://app.example.test/api/webhooks/${provider}`, {
    method: "POST",
    headers: { "stripe-signature": "t=1,v1=test" },
    body: "{}",
  });
}

describe("Convex Stripe webhook ownership recovery", () => {
  it("recovers checkout ownership from the subscription when the session has no actor", async () => {
    const calls: ActionCall[] = [];
    const handler = loadHandler({
      event: {
        id: "evt_checkout_1",
        type: "checkout.session.completed",
        created: 1_700_000_000,
        data: {
          object: {
            id: "cs_1",
            payment_status: "paid",
            subscription: "sub_1",
            customer: "cus_1",
            customer_details: { email: "user@example.test" },
            metadata: { requestKey: "request_1" },
            client_reference_id: null,
            url: "https://checkout.stripe.test/cs_1",
            amount_total: 1_000,
            currency: "usd",
          },
        },
      },
      subscription: {
        id: "sub_1",
        status: "active",
        metadata: { userId: "user_1" },
        items: { data: [{ current_period_end: 1_800_000_000 }] },
        trial_end: null,
      },
      stateClaim: null,
      calls,
    });

    const response = await handler(request("stripe"));
    expect(response.status).toBe(200);
    expect(calls.map(({ operation }) => operation)).toEqual([
      "claimWebhookEvent",
      "upsertCheckout",
      "upsertCustomer",
      "claimProviderSubscriptionState",
      "createProviderSubscriptionState",
      "completeWebhookEvent",
    ]);
    expect(calls[1]?.input).toMatchObject({
      userId: "user_1",
      provider: "stripe",
      providerCheckoutId: "cs_1",
      status: "completed",
    });
    expect(calls[4]?.input).toMatchObject({ userId: "user_1", providerSubscriptionId: "sub_1" });
  });

  it("creates a missing subscription for an invoice when provider metadata owns it", async () => {
    const calls: ActionCall[] = [];
    const handler = loadHandler({
      event: {
        id: "evt_invoice_1",
        type: "invoice.paid",
        created: 1_700_000_100,
        data: {
          object: {
            id: "in_1",
            amount_paid: 2_500,
            currency: "usd",
            customer: "cus_1",
            parent: { subscription_details: { subscription: "sub_1" } },
            hosted_invoice_url: "https://invoice.stripe.test/in_1",
            metadata: {},
          },
        },
      },
      subscription: {
        id: "sub_1",
        status: "active",
        metadata: { userId: "user_1" },
        items: { data: [{ current_period_end: 1_800_000_000 }] },
        trial_end: null,
      },
      stateClaim: null,
      calls,
    });

    const response = await handler(request("stripe"));
    expect(response.status).toBe(200);
    expect(calls.map(({ operation }) => operation)).toEqual([
      "claimWebhookEvent",
      "claimProviderSubscriptionState",
      "createProviderSubscriptionState",
      "upsertInvoice",
      "completeWebhookEvent",
    ]);
    expect(calls[2]?.input).toMatchObject({ userId: "user_1", providerSubscriptionId: "sub_1" });
    expect(calls[3]?.input).toMatchObject({
      userId: "user_1",
      provider: "stripe",
      providerInvoiceId: "in_1",
      amount: 2_500,
    });
  });

  it("leaves a genuinely foreign checkout untouched", async () => {
    const calls: ActionCall[] = [];
    const handler = loadHandler({
      event: {
        id: "evt_checkout_foreign",
        type: "checkout.session.completed",
        created: 1_700_000_000,
        data: {
          object: {
            id: "cs_foreign",
            payment_status: "paid",
            subscription: null,
            customer: null,
            metadata: null,
            client_reference_id: null,
          },
        },
      },
      subscription: {},
      stateClaim: null,
      calls,
    });

    const response = await handler(request("stripe"));
    expect(response.status).toBe(200);
    expect(calls.map(({ operation }) => operation)).toEqual([
      "claimWebhookEvent",
      "completeWebhookEvent",
    ]);
  });
});
