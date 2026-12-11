// @allow-long 430: one adapter owns dense, BM25, graph, and ingest SQL for the retrieval index
import type { ProjectMode } from "../../lib/addons.js";
import { file, type TemplateFile } from "../shared.js";

function adapterRoot(mode: ProjectMode): string {
  return mode === "monorepo"
    ? "packages/api/src/adapters/retrieval"
    : "src/server/adapters/retrieval";
}

function adapterImports(mode: ProjectMode): string {
  if (mode === "monorepo") {
    return `import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@repo/database";
import {
  retrievalChunkEntities,
  retrievalChunkTerms,
  retrievalChunks,
  retrievalDocuments,
  retrievalEntities,
  retrievalIndexMeta,
  retrievalRelations,
} from "@repo/database/schema";
import {
  LEXICAL_TOKENIZER_VERSION,
  type RankedCandidate,
  type RetrievalChunk,
  type RetrievalFilter,
} from "@repo/modules/retrieval";
import {
  RETRIEVAL_LIMITS,
  type DenseSearchInput,
  type GraphSearchInput,
  type LexicalSearchInput,
  type RetrievalIndexPort,
  type RetrievalIngestPort,
} from "@repo/services/retrieval";`;
  }
  return `import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  retrievalChunkEntities,
  retrievalChunkTerms,
  retrievalChunks,
  retrievalDocuments,
  retrievalEntities,
  retrievalIndexMeta,
  retrievalRelations,
} from "../../db/schema/retrieval";
import {
  LEXICAL_TOKENIZER_VERSION,
  type RankedCandidate,
  type RetrievalChunk,
  type RetrievalFilter,
} from "@/server/modules/retrieval";
import {
  RETRIEVAL_LIMITS,
  type DenseSearchInput,
  type GraphSearchInput,
  type LexicalSearchInput,
  type RetrievalIndexPort,
  type RetrievalIngestPort,
} from "@/server/services/retrieval";`;
}

function adapterContent(mode: ProjectMode): string {
  return `${adapterImports(mode)}

/**
 * Postgres hybrid index.
 *
 * The stock Postgres image carries no vector extension, so the dense arm is an
 * exact cosine scan over \`real[]\`; the lexical arm is real BM25 over postings;
 * the graph arm is a bounded recursive walk over entity relations. Every arm
 * applies the owner filter inside its query before ranking, so no caller can
 * retrieve another owner's chunk.
 */

const MAX_GRAPH_DEPTH = 2;
const MAX_ENTITY_TERMS_PER_CHUNK = 8;
const ENTITY_MIN_TERM_FREQUENCY = 2;
const MAX_ROWS_PER_INSERT = 500;

type ScoredRow = { readonly chunkId: string; readonly score: number | string };

function rank(rows: readonly ScoredRow[]): RankedCandidate[] {
  return rows.map((row, index) => ({
    chunkId: row.chunkId,
    score: Number.isFinite(Number(row.score)) ? Number(row.score) : 0,
    rank: index + 1,
  }));
}

function filterClause(filter: RetrievalFilter) {
  const clauses = [sql\`d.owner_id = \${filter.ownerId}\`];
  if (filter.documentIds !== undefined) {
    clauses.push(
      filter.documentIds.length === 0
        ? sql\`false\`
        : sql\`c.document_id in (\${sql.join(
            filter.documentIds.map((id) => sql\`\${id}\`),
            sql\`, \`,
          )})\`,
    );
  }
  if (filter.languages !== undefined) {
    clauses.push(
      filter.languages.length === 0
        ? sql\`false\`
        : sql\`d.language in (\${sql.join(
            filter.languages.map((language) => sql\`\${language}\`),
            sql\`, \`,
          )})\`,
    );
  }
  return sql.join(clauses, sql\` and \`);
}

function termList(terms: readonly string[]) {
  return sql.join(
    terms.map((term) => sql\`\${term}\`),
    sql\`, \`,
  );
}

async function denseSearch(input: DenseSearchInput): Promise<RankedCandidate[]> {
  if (input.embedding.length === 0 || !input.embedding.every(Number.isFinite)) return [];
  const vector = sql\`array[\${sql.join(
    input.embedding.map((value) => sql\`\${value}::real\`),
    sql\`, \`,
  )}]::real[]\`;
  const result = await db.execute(sql\`
    select c.id as "chunkId",
           case
             when v.chunk_norm = 0 or v.query_norm = 0 then 0
             else v.dot / (sqrt(v.chunk_norm) * sqrt(v.query_norm))
           end as score
    from retrieval_chunks c
    join retrieval_documents d on d.id = c.document_id
    cross join lateral (
      select
        coalesce(sum(ce.value * qe.value), 0) as dot,
        (select coalesce(sum(value * value), 0) from unnest(c.embedding) as value) as chunk_norm,
        (select coalesce(sum(value * value), 0) from unnest(\${vector}) as value) as query_norm
      from unnest(c.embedding) with ordinality as ce(value, ordinal)
      join unnest(\${vector}) with ordinality as qe(value, ordinal)
        on qe.ordinal = ce.ordinal
    ) v
    where c.embedding_model = \${input.model}
      and \${filterClause(input.filter)}
    order by score desc, c.id
    limit \${input.limit}
  \`);
  return rank((result as unknown as { rows: ScoredRow[] }).rows);
}

async function lexicalSearch(input: LexicalSearchInput): Promise<RankedCandidate[]> {
  const terms = [...new Set(input.terms)].slice(0, 32);
  if (terms.length === 0) return [];
  const [meta] = await db
    .select()
    .from(retrievalIndexMeta)
    .where(eq(retrievalIndexMeta.embeddingModel, input.model))
    .limit(1);
  if (!meta || meta.chunkCount === 0) return [];
  const result = await db.execute(sql\`
    with stats as (
      select \${meta.chunkCount}::real as total_chunks,
             greatest(\${meta.averageDocumentLength}::real, 1) as average_length
    ),
    term_frequency as (
      select p.term, count(distinct p.chunk_id)::real as frequency
      from retrieval_chunk_terms p
      where p.term in (\${termList(terms)})
      group by p.term
    )
    select p.chunk_id as "chunkId",
           sum(
             ln(1 + (stats.total_chunks - term_frequency.frequency + 0.5) /
                     (term_frequency.frequency + 0.5)) *
             (p.term_frequency * (\${RETRIEVAL_LIMITS.bm25K1}::float8 + 1)) /
             (p.term_frequency + \${RETRIEVAL_LIMITS.bm25K1}::float8 *
               (1 - \${RETRIEVAL_LIMITS.bm25B}::float8 + \${RETRIEVAL_LIMITS.bm25B}::float8 *
                 c.token_count / stats.average_length))
           ) as score
    from retrieval_chunk_terms p
    join term_frequency on term_frequency.term = p.term
    join retrieval_chunks c on c.id = p.chunk_id
    join retrieval_documents d on d.id = c.document_id
    cross join stats
    where p.term in (\${termList(terms)})
      and c.embedding_model = \${input.model}
      and \${filterClause(input.filter)}
    group by p.chunk_id
    order by score desc, p.chunk_id
    limit \${input.limit}
  \`);
  return rank((result as unknown as { rows: ScoredRow[] }).rows);
}

async function graphSearch(input: GraphSearchInput): Promise<RankedCandidate[]> {
  const terms = [...new Set(input.terms)].slice(0, 32);
  if (terms.length === 0) return [];
  const result = await db.execute(sql\`
    with recursive seeds as (
      select id from retrieval_entities
      where owner_id = \${input.filter.ownerId}
        and normalized_name in (\${termList(terms)})
    ),
    walk as (
      select id, 0 as depth, 1.0::real as weight from seeds
      union
      select r.to_entity_id, w.depth + 1, w.weight * r.weight
      from walk w
      join retrieval_relations r on r.from_entity_id = w.id
      where w.depth < \${MAX_GRAPH_DEPTH}
    ),
    reached as (
      select id, max(weight) as weight from walk group by id
    )
    select ce.chunk_id as "chunkId", sum(reached.weight)::real as score
    from reached
    join retrieval_chunk_entities ce on ce.entity_id = reached.id
    join retrieval_chunks c on c.id = ce.chunk_id
    join retrieval_documents d on d.id = c.document_id
    where \${filterClause(input.filter)}
    group by ce.chunk_id
    order by score desc, ce.chunk_id
    limit \${input.limit}
  \`);
  return rank((result as unknown as { rows: ScoredRow[] }).rows);
}

async function loadChunks(chunkIds: readonly string[]): Promise<RetrievalChunk[]> {
  if (chunkIds.length === 0) return [];
  return await db
    .select({
      chunkId: retrievalChunks.id,
      documentId: retrievalChunks.documentId,
      title: retrievalDocuments.title,
      sectionPath: retrievalChunks.sectionPath,
      content: retrievalChunks.content,
      language: retrievalDocuments.language,
    })
    .from(retrievalChunks)
    .innerJoin(retrievalDocuments, eq(retrievalDocuments.id, retrievalChunks.documentId))
    .where(inArray(retrievalChunks.id, [...new Set(chunkIds)]));
}

async function upsertDocument(input: {
  readonly ownerId: string;
  readonly title: string;
  readonly sourceUri: string | null;
  readonly language: string;
  readonly contentHash: string;
}): Promise<string> {
  const [row] = await db
    .insert(retrievalDocuments)
    .values({
      ownerId: input.ownerId,
      title: input.title,
      sourceUri: input.sourceUri,
      language: input.language,
      contentHash: input.contentHash,
    })
    .onConflictDoUpdate({
      target: [retrievalDocuments.ownerId, retrievalDocuments.contentHash],
      set: {
        title: input.title,
        sourceUri: input.sourceUri,
        language: input.language,
        updatedAt: new Date(),
      },
    })
    .returning({ id: retrievalDocuments.id });
  if (!row) throw new Error("Retrieval document was not upserted");
  return row.id;
}

function entityTerms(terms: ReadonlyMap<string, number>): string[] {
  return [...terms.entries()]
    .filter(([, frequency]) => frequency >= ENTITY_MIN_TERM_FREQUENCY)
    .sort(([leftTerm, leftFrequency], [rightTerm, rightFrequency]) =>
      rightFrequency === leftFrequency
        ? leftTerm.localeCompare(rightTerm)
        : rightFrequency - leftFrequency,
    )
    .slice(0, MAX_ENTITY_TERMS_PER_CHUNK)
    .map(([term]) => term);
}

async function replaceChunks(input: {
  readonly documentId: string;
  readonly embeddingModel: string;
  readonly chunks: readonly {
    readonly index: number;
    readonly sectionPath: string;
    readonly content: string;
    readonly contextualizedContent: string;
    readonly contentHash: string;
    readonly tokenCount: number;
    readonly embedding: readonly number[];
    readonly terms: ReadonlyMap<string, number>;
  }[];
}): Promise<void> {
  await db.transaction(async (transaction) => {
    const [document] = await transaction
      .select({ ownerId: retrievalDocuments.ownerId })
      .from(retrievalDocuments)
      .where(eq(retrievalDocuments.id, input.documentId))
      .limit(1);
    if (!document) throw new Error("Retrieval document does not exist");
    await transaction
      .delete(retrievalChunks)
      .where(eq(retrievalChunks.documentId, input.documentId));
    if (input.chunks.length === 0) return;
    const inserted = await transaction
      .insert(retrievalChunks)
      .values(
        input.chunks.map((chunk) => ({
          documentId: input.documentId,
          chunkIndex: chunk.index,
          sectionPath: chunk.sectionPath,
          content: chunk.content,
          contextualizedContent: chunk.contextualizedContent,
          contentHash: chunk.contentHash,
          tokenCount: chunk.tokenCount,
          embeddingModel: input.embeddingModel,
          embedding: [...chunk.embedding],
        })),
      )
      .returning({ id: retrievalChunks.id, chunkIndex: retrievalChunks.chunkIndex });
    const idByIndex = new Map(inserted.map((row) => [row.chunkIndex, row.id]));
    const postings: { chunkId: string; term: string; termFrequency: number }[] = [];
    const mentions: { chunkId: string; entityId: string }[] = [];
    const entityNames = new Map<string, string>();
    for (const chunk of input.chunks) {
      const chunkId = idByIndex.get(chunk.index);
      if (!chunkId) throw new Error("Retrieval chunk insert did not return every ordinal");
      for (const [term, frequency] of chunk.terms) {
        postings.push({ chunkId, term, termFrequency: frequency });
      }
      for (const term of entityTerms(chunk.terms)) {
        entityNames.set(term, term);
        mentions.push({ chunkId, entityId: term });
      }
    }
    if (entityNames.size > 0) {
      const names = [...entityNames.keys()];
      for (let index = 0; index < names.length; index += MAX_ROWS_PER_INSERT) {
        await transaction
          .insert(retrievalEntities)
          .values(
            names.slice(index, index + MAX_ROWS_PER_INSERT).map((normalizedName) => ({
              ownerId: document.ownerId,
              name: entityNames.get(normalizedName) ?? normalizedName,
              normalizedName,
            })),
          )
          .onConflictDoNothing({
            target: [retrievalEntities.ownerId, retrievalEntities.normalizedName],
          });
      }
      const stored = await transaction
        .select({ id: retrievalEntities.id, normalizedName: retrievalEntities.normalizedName })
        .from(retrievalEntities)
        .where(
          and(
            eq(retrievalEntities.ownerId, document.ownerId),
            inArray(retrievalEntities.normalizedName, names),
          ),
        );
      const entityIdByName = new Map(stored.map((row) => [row.normalizedName, row.id]));
      for (let index = 0; index < mentions.length; index += MAX_ROWS_PER_INSERT) {
        const rows = mentions
          .slice(index, index + MAX_ROWS_PER_INSERT)
          .flatMap((mention) => {
            const entityId = entityIdByName.get(mention.entityId);
            return entityId ? [{ chunkId: mention.chunkId, entityId }] : [];
          });
        if (rows.length > 0)
          await transaction
            .insert(retrievalChunkEntities)
            .values(rows)
            .onConflictDoNothing();
      }
    }
    for (let index = 0; index < postings.length; index += MAX_ROWS_PER_INSERT) {
      await transaction.insert(retrievalChunkTerms).values(
        postings.slice(index, index + MAX_ROWS_PER_INSERT),
      );
    }
  });
}

async function refreshIndexMeta(embeddingModel: string): Promise<void> {
  await db.transaction(async (transaction) => {
    const [aggregate] = await transaction
      .select({
        chunkCount: sql<number>\`count(*)::int\`,
        averageDocumentLength: sql<number>\`coalesce(avg(\${retrievalChunks.tokenCount}), 0)::real\`,
      })
      .from(retrievalChunks)
      .where(eq(retrievalChunks.embeddingModel, embeddingModel));
    await transaction
      .delete(retrievalIndexMeta)
      .where(eq(retrievalIndexMeta.embeddingModel, embeddingModel));
    if (!aggregate || aggregate.chunkCount === 0) return;
    await transaction.insert(retrievalIndexMeta).values({
      embeddingModel,
      chunkCount: aggregate.chunkCount,
      averageDocumentLength: aggregate.averageDocumentLength,
      tokenizerVersion: LEXICAL_TOKENIZER_VERSION,
      updatedAt: new Date(),
    });
  });
}

export const postgresRetrievalIndex = {
  denseSearch,
  lexicalSearch,
  graphSearch,
  loadChunks,
} satisfies RetrievalIndexPort;

export const postgresRetrievalIngest = {
  upsertDocument,
  replaceChunks,
  refreshIndexMeta,
} satisfies RetrievalIngestPort;
`;
}

export function retrievalPostgresAdapterFiles(mode: ProjectMode): TemplateFile[] {
  return [file(`${adapterRoot(mode)}/postgres.ts`, adapterContent(mode))];
}
