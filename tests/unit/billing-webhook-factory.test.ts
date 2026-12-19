import { describe, expect, it } from "bun:test";
import {
  allWebhookFiles,
  webhookFilesForProvider,
} from "../../src/templates/billing/webhooks/factory.js";

describe("billing webhook factory", () => {
  it("threads the database choice through provider and all-provider helpers", () => {
    const postgres = webhookFilesForProvider("stripe", "monorepo", ["next"], "postgres");
    const convex = webhookFilesForProvider("stripe", "monorepo", ["next"], "convex");

    expect(postgres).toHaveLength(1);
    expect(convex).toHaveLength(1);
    expect(postgres[0]?.content).toContain('from "@repo/database"');
    expect(postgres[0]?.content).not.toContain("billingServer.mutate");
    expect(convex[0]?.content).toContain("billingServer.mutate");

    const all = allWebhookFiles("monorepo", ["next"], "convex");
    expect(all).toHaveLength(4);
    expect(all.every((entry) => entry.content.includes("billingServer.mutate"))).toBe(true);
  });
});
