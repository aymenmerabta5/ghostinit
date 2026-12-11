import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import * as pgCore from "drizzle-orm/pg-core";
import { retrievalPostgresAdapterFiles } from "../../src/templates/retrieval/postgres.js";
import { retrievalSchemaFiles } from "../../src/templates/retrieval/schema.js";
import { executeGeneratedModule } from "../helpers/generated-retrieval-harness.js";

const DDL = `
create table users (id text primary key);
create table retrieval_documents (
  id text primary key,
  owner_id text not null references users(id) on delete cascade,
  title text not null,
  source_uri text,
  language text not null default 'en',
  content_hash text not null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);
create unique index retrieval_documents_owner_hash_uidx on retrieval_documents (owner_id, content_hash);
create table retrieval_chunks (
  id text primary key,
  document_id text not null references retrieval_documents(id) on delete cascade,
  chunk_index integer not null,
  section_path text not null default '',
  content text not null,
  contextualized_content text not null,
  content_hash text not null,
  token_count integer not null,
  embedding_model text not null,
  embedding real[] not null,
  created_at timestamp not null default now()
);
create unique index retrieval_chunks_document_ordinal_uidx on retrieval_chunks (document_id, chunk_index);
create table retrieval_chunk_terms (
  chunk_id text not null references retrieval_chunks(id) on delete cascade,
  term text not null,
  term_frequency integer not null,
  primary key (chunk_id, term)
);
create table retrieval_index_meta (
  embedding_model text primary key,
  chunk_count integer not null,
  average_document_length real not null,
  tokenizer_version text not null,
  updated_at timestamp not null default now()
);
create table retrieval_entities (
  id text primary key,
  owner_id text not null references users(id) on delete cascade,
  name text not null,
  normalized_name text not null,
  kind text not null default 'term',
  created_at timestamp not null default now()
);
create unique index retrieval_entities_owner_name_uidx on retrieval_entities (owner_id, normalized_name);
create table retrieval_relations (
  from_entity_id text not null references retrieval_entities(id) on delete cascade,
  to_entity_id text not null references retrieval_entities(id) on delete cascade,
  relation text not null default 'related',
  weight real not null default 1,
  primary key (from_entity_id, to_entity_id, relation)
);
create table retrieval_chunk_entities (
  chunk_id text not null references retrieval_chunks(id) on delete cascade,
  entity_id text not null references retrieval_entities(id) on delete cascade,
  primary key (chunk_id, entity_id)
);
`;

interface ScoredCandidate {
  chunkId: string;
  score: number;
  rank: number;
}

interface RetrievalIndex {
  denseSearch(input: {
    embedding: readonly number[];
    model: string;
    limit: number;
    filter: { ownerId: string; documentIds?: readonly string[]; languages?: readonly string[] };
  }): Promise<ScoredCandidate[]>;
  lexicalSearch(input: {
    terms: readonly string[];
    model: string;
    limit: number;
    filter: { ownerId: string; documentIds?: readonly string[]; languages?: readonly string[] };
  }): Promise<ScoredCandidate[]>;
  graphSearch(input: {
    terms: readonly string[];
    limit: number;
    filter: { ownerId: string; documentIds?: readonly string[]; languages?: readonly string[] };
  }): Promise<ScoredCandidate[]>;
  loadChunks(chunkIds: readonly string[]): Promise<
    {
      chunkId: string;
      documentId: string;
      title: string;
      sectionPath: string;
      content: string;
      language: string;
    }[]
  >;
}

interface RetrievalIngest {
  upsertDocument(input: {
    ownerId: string;
    title: string;
    sourceUri: string | null;
    language: string;
    contentHash: string;
  }): Promise<string>;
  replaceChunks(input: {
    documentId: string;
    embeddingModel: string;
    chunks: readonly {
      index: number;
      sectionPath: string;
      content: string;
      contextualizedContent: string;
      contentHash: string;
      tokenCount: number;
      embedding: readonly number[];
      terms: ReadonlyMap<string, number>;
    }[];
  }): Promise<void>;
  refreshIndexMeta(embeddingModel: string): Promise<void>;
}

const source = (files: { path: string; content: string }[], name: string): string =>
  files.find((entry) => entry.path.endsWith(`/${name}.ts`))?.content ?? "";

describe("generated retrieval Postgres adapter", () => {
  let client: PGlite;
  let db: PgliteDatabase;
  let index: RetrievalIndex;
  let ingest: RetrievalIngest;
  let documentId: string;
  let foreignChunkId: string;

  beforeAll(async () => {
    client = new PGlite();
    await client.waitReady;
    await client.exec(DDL);
    db = drizzle(client);
    const users = pgCore.pgTable("users", { id: pgCore.text("id").primaryKey() });
    const schema = executeGeneratedModule<Record<string, unknown>>(
      source(retrievalSchemaFiles("monorepo"), "retrieval"),
      [
        "retrievalDocuments",
        "retrievalChunks",
        "retrievalChunkTerms",
        "retrievalIndexMeta",
        "retrievalEntities",
        "retrievalRelations",
        "retrievalChunkEntities",
      ],
      { ...pgCore, randomUUID, users },
    );
    const adapter = executeGeneratedModule<{
      postgresRetrievalIndex: RetrievalIndex;
      postgresRetrievalIngest: RetrievalIngest;
    }>(
      source(retrievalPostgresAdapterFiles("monorepo"), "postgres"),
      ["postgresRetrievalIndex", "postgresRetrievalIngest"],
      {
        db,
        sql,
        eq,
        and,
        inArray,
        retrievalChunkEntities: schema.retrievalChunkEntities,
        retrievalChunkTerms: schema.retrievalChunkTerms,
        retrievalChunks: schema.retrievalChunks,
        retrievalDocuments: schema.retrievalDocuments,
        retrievalEntities: schema.retrievalEntities,
        retrievalIndexMeta: schema.retrievalIndexMeta,
        retrievalRelations: schema.retrievalRelations,
        LEXICAL_TOKENIZER_VERSION: "lexical-fold-v1",
        RETRIEVAL_LIMITS: { bm25K1: 1.2, bm25B: 0.75 },
      },
    );
    index = adapter.postgresRetrievalIndex;
    ingest = adapter.postgresRetrievalIngest;

    await client.exec("insert into users (id) values ('owner-1'), ('owner-2');");
    documentId = await ingest.upsertDocument({
      ownerId: "owner-1",
      title: "Alpha guide",
      sourceUri: null,
      language: "en",
      contentHash: "hash-1",
    });
    await ingest.replaceChunks({
      documentId,
      embeddingModel: "test-model",
      chunks: [
        {
          index: 0,
          sectionPath: "Intro",
          content: "alpha beta",
          contextualizedContent: "Alpha guide > Intro\nalpha beta",
          contentHash: "chunk-1",
          tokenCount: 2,
          embedding: [1, 0, 0],
          terms: new Map([
            ["alpha", 2],
            ["beta", 1],
          ]),
        },
        {
          index: 1,
          sectionPath: "Body",
          content: "gamma",
          contextualizedContent: "Alpha guide > Body\ngamma",
          contentHash: "chunk-2",
          tokenCount: 1,
          embedding: [0, 1, 0],
          terms: new Map([["gamma", 2]]),
        },
      ],
    });
    await ingest.refreshIndexMeta("test-model");

    const foreignDocumentId = await ingest.upsertDocument({
      ownerId: "owner-2",
      title: "Foreign guide",
      sourceUri: null,
      language: "ar",
      contentHash: "hash-2",
    });
    await ingest.replaceChunks({
      documentId: foreignDocumentId,
      embeddingModel: "test-model",
      chunks: [
        {
          index: 0,
          sectionPath: "",
          content: "alpha secret",
          contextualizedContent: "Foreign guide\nalpha secret",
          contentHash: "chunk-3",
          tokenCount: 2,
          embedding: [1, 0, 0],
          terms: new Map([
            ["alpha", 3],
            ["secret", 1],
          ]),
        },
      ],
    });
    await ingest.refreshIndexMeta("test-model");
    const foreign = await db.execute(
      sql`select id from retrieval_chunks where content = 'alpha secret'`,
    );
    foreignChunkId = (foreign as unknown as { rows: { id: string }[] }).rows[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  test("index metadata aggregates the corpus per embedding model", async () => {
    const meta = await db.execute(sql`select * from retrieval_index_meta`);
    const rows = (meta as unknown as { rows: Record<string, unknown>[] }).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      embedding_model: "test-model",
      chunk_count: 3,
      tokenizer_version: "lexical-fold-v1",
    });
    expect(Number(rows[0]!.average_document_length)).toBeCloseTo(5 / 3, 5);
  });

  test("dense search ranks by exact cosine and never crosses owners", async () => {
    const hits = await index.denseSearch({
      embedding: [1, 0, 0],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1" },
    });
    expect(hits).toHaveLength(2);
    expect(hits[0]!.rank).toBe(1);
    expect(hits[0]!.score).toBeCloseTo(1, 5);
    expect(hits[0]!.chunkId).not.toBe(foreignChunkId);
    expect(hits[1]!.score).toBeCloseTo(0, 5);
    expect(hits.map((hit) => hit.chunkId)).not.toContain(foreignChunkId);
  });

  test("dense filters narrow documents and languages before ranking", async () => {
    const empty = await index.denseSearch({
      embedding: [1, 0, 0],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1", languages: ["ar"] },
    });
    expect(empty).toEqual([]);
    const scoped = await index.denseSearch({
      embedding: [1, 0, 0],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1", documentIds: [documentId] },
    });
    expect(scoped).toHaveLength(2);
  });

  test("lexical search scores real BM25 postings within the owner", async () => {
    const alpha = await index.lexicalSearch({
      terms: ["alpha"],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1" },
    });
    expect(alpha).toHaveLength(1);
    expect(alpha[0]!.rank).toBe(1);
    expect(alpha[0]!.score).toBeGreaterThan(0);
    const foreign = await index.lexicalSearch({
      terms: ["alpha"],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-2" },
    });
    expect(foreign).toHaveLength(1);
    expect(foreign[0]!.chunkId).toBe(foreignChunkId);
  });

  test("graph search expands from owner-scoped entity mentions", async () => {
    const hits = await index.graphSearch({
      terms: ["alpha"],
      limit: 10,
      filter: { ownerId: "owner-1" },
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]!.score).toBeGreaterThan(0);
    const foreign = await index.graphSearch({
      terms: ["alpha"],
      limit: 10,
      filter: { ownerId: "owner-2" },
    });
    expect(foreign).toHaveLength(1);
    expect(foreign[0]!.chunkId).toBe(foreignChunkId);
  });

  test("loadChunks joins stored passages with their document metadata", async () => {
    const hits = await index.denseSearch({
      embedding: [1, 0, 0],
      model: "test-model",
      limit: 1,
      filter: { ownerId: "owner-1" },
    });
    const chunks = await index.loadChunks([hits[0]!.chunkId, "missing"]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      documentId,
      title: "Alpha guide",
      sectionPath: "Intro",
      content: "alpha beta",
      language: "en",
    });
    expect(await index.loadChunks([])).toEqual([]);
  });

  test("replacing chunks removes stale postings and entity mentions", async () => {
    await ingest.replaceChunks({
      documentId,
      embeddingModel: "test-model",
      chunks: [
        {
          index: 0,
          sectionPath: "Rewritten",
          content: "delta",
          contextualizedContent: "Alpha guide > Rewritten\ndelta",
          contentHash: "chunk-4",
          tokenCount: 1,
          embedding: [0, 0, 1],
          terms: new Map([["delta", 2]]),
        },
      ],
    });
    await ingest.refreshIndexMeta("test-model");
    const stale = await index.lexicalSearch({
      terms: ["alpha"],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1" },
    });
    expect(stale).toEqual([]);
    const rewritten = await index.lexicalSearch({
      terms: ["delta"],
      model: "test-model",
      limit: 10,
      filter: { ownerId: "owner-1" },
    });
    expect(rewritten).toHaveLength(1);
    const mentions = await db.execute(
      sql`select count(*)::int as count from retrieval_chunk_entities where entity_id in (select id from retrieval_entities where owner_id = 'owner-1' and normalized_name = 'alpha')`,
    );
    expect((mentions as unknown as { rows: { count: number }[] }).rows[0]!.count).toBe(0);
  });
});
