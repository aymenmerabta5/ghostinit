// @ts-nocheck - template
import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { billingProviderEnum } from "../enums.js";

/**
 * Idempotency ledger for provider deliveries.
 *
 * `payload` holds the full provider envelope, so rows are PII-bearing. The
 * generated Postgres webhook routes opportunistically prune deliveries older
 * than the bounded retention window (see postgresWebhookClaimHelpers); rows
 * with a live lease are never pruned. Keep an index on createdAt for that
 * delete. The Convex mutation does not prune yet, so a Convex deployment must
 * add a scheduled 30-day deletion before production.
 */
export const webhook_events = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: billingProviderEnum("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    processed: boolean("processed").notNull().default(false),
    attemptCount: integer("attempt_count").notNull().default(0),
    processingStartedAt: timestamp("processing_started_at"),
    leaseToken: text("lease_token"),
    processedAt: timestamp("processed_at"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("webhook_events_provider_event_unique").on(t.provider, t.providerEventId),
    uniqueIndex("webhook_events_lease_token_unique").on(t.leaseToken),
    index("webhook_events_provider_idx").on(t.provider),
    index("webhook_events_type_idx").on(t.type),
    index("webhook_events_processed_idx").on(t.processed),
    index("webhook_events_processed_created_idx").on(t.processed, t.createdAt),
  ],
);
