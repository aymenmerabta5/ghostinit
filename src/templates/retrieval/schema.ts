import { file, type TemplateFile } from "../shared.js";
import type { ProjectMode } from "../../lib/addons.js";

function schemaPath(mode: ProjectMode): string {
  return mode === "monorepo"
    ? "packages/database/src/schema/retrieval.ts"
    : "src/server/db/schema/retrieval.ts";
}

function schemaContent(): string {
  return `import { randomUUID } from "node:crypto";
import { index, integer, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { users } from "./auth";

/**
 * Retrieval corpus.
 *
 * The corpus is owner-scoped: every read joins back to the owner, and the API
 * adapters apply that filter inside each arm before ranking. Embeddings are
 * plain \`real[]\` on purpose - the stock Postgres image carries no vector
 * extension, so the dense arm computes an exact cosine similarity. That is the
 * right trade for a starter corpus; move to pgvector + HNSW when a measured
 * latency budget needs it, and rebuild the index in a new table.
 */

export const retrievalDocuments = pgTable(
  "retrieval_documents",
  {
    id: text("id").primaryKey().$defaultFn(randomUUID),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sourceUri: text("source_uri"),
    language: text("language").notNull().default("en"),
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("retrieval_documents_owner_hash_uidx").on(table.ownerId, table.contentHash),
    index("retrieval_documents_owner_idx").on(table.ownerId, table.createdAt),
  ],
);

export const retrievalChunks = pgTable(
  "retrieval_chunks",
  {
    id: text("id").primaryKey().$defaultFn(randomUUID),
    documentId: text("document_id")
      .notNull()
      .references(() => retrievalDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    sectionPath: text("section_path").notNull().default(""),
    content: text("content").notNull(),
    contextualizedContent: text("contextualized_content").notNull(),
    contentHash: text("content_hash").notNull(),
    tokenCount: integer("token_count").notNull(),
    embeddingModel: text("embedding_model").notNull(),
    // Exact cosine scan today; swap to halfvec + HNSW behind a measured limit.
    embedding: real("embedding").array().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("retrieval_chunks_document_ordinal_uidx").on(table.documentId, table.chunkIndex),
    index("retrieval_chunks_model_idx").on(table.embeddingModel),
    index("retrieval_chunks_document_idx").on(table.documentId),
  ],
);

/** BM25 postings: one row per (chunk, term) with its in-chunk frequency. */
export const retrievalChunkTerms = pgTable(
  "retrieval_chunk_terms",
  {
    chunkId: text("chunk_id")
      .notNull()
      .references(() => retrievalChunks.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    termFrequency: integer("term_frequency").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.chunkId, table.term] }),
    index("retrieval_chunk_terms_term_idx").on(table.term),
  ],
);

/** Global corpus statistics for one embedding model; BM25 IDF and length norm read it. */
export const retrievalIndexMeta = pgTable("retrieval_index_meta", {
  embeddingModel: text("embedding_model").primaryKey(),
  chunkCount: integer("chunk_count").notNull(),
  averageDocumentLength: real("average_document_length").notNull(),
  tokenizerVersion: text("tokenizer_version").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Deterministic entity graph.
 *
 * The graph is derived from the corpus, not a second source of truth: entity
 * mentions come from the same tokenizer as the lexical arm, relations are
 * explicit rows, and a chunk links to the entities it mentions. Graph expansion
 * is a recursive walk over this adjacency, so it needs no external service.
 */
export const retrievalEntities = pgTable(
  "retrieval_entities",
  {
    id: text("id").primaryKey().$defaultFn(randomUUID),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    kind: text("kind").notNull().default("term"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("retrieval_entities_owner_name_uidx").on(table.ownerId, table.normalizedName),
  ],
);

export const retrievalRelations = pgTable(
  "retrieval_relations",
  {
    fromEntityId: text("from_entity_id")
      .notNull()
      .references(() => retrievalEntities.id, { onDelete: "cascade" }),
    toEntityId: text("to_entity_id")
      .notNull()
      .references(() => retrievalEntities.id, { onDelete: "cascade" }),
    relation: text("relation").notNull().default("related"),
    weight: real("weight").notNull().default(1),
  },
  (table) => [
    primaryKey({ columns: [table.fromEntityId, table.toEntityId, table.relation] }),
    index("retrieval_relations_to_idx").on(table.toEntityId),
  ],
);

export const retrievalChunkEntities = pgTable(
  "retrieval_chunk_entities",
  {
    chunkId: text("chunk_id")
      .notNull()
      .references(() => retrievalChunks.id, { onDelete: "cascade" }),
    entityId: text("entity_id")
      .notNull()
      .references(() => retrievalEntities.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.chunkId, table.entityId] }),
    index("retrieval_chunk_entities_entity_idx").on(table.entityId),
  ],
);
`;
}

export function retrievalSchemaFiles(mode: ProjectMode): TemplateFile[] {
  return [file(schemaPath(mode), schemaContent())];
}
