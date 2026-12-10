// @allow-long 330: one renderer emits the retrieval ports, policy and orchestration as a coherent application layer
import { file, type TemplateFile } from "../shared.js";
import type { ProjectMode } from "../../lib/addons.js";

function serviceRoot(mode: ProjectMode): string {
  return mode === "monorepo" ? "packages/services/src/retrieval" : "src/server/services/retrieval";
}

function moduleSpecifier(mode: ProjectMode): string {
  return mode === "monorepo" ? "@repo/modules/retrieval" : "@/server/modules/retrieval";
}

function portsContent(mode: ProjectMode): string {
  return `import type { RankedCandidate, RetrievalChunk, RetrievalFilter } from "${moduleSpecifier(mode)}";

/**
 * Inward-facing retrieval ports. Adapters live in the API package; domain code
 * never imports an HTTP client, a vector SDK or a database driver.
 */

export interface EmbeddingPort {
  readonly model: string;
  embedQuery(text: string, signal?: AbortSignal): Promise<number[]>;
  embedDocuments(texts: readonly string[], signal?: AbortSignal): Promise<number[][]>;
}

export interface DenseSearchInput {
  readonly embedding: readonly number[];
  readonly model: string;
  readonly limit: number;
  readonly filter: RetrievalFilter;
}

export interface LexicalSearchInput {
  readonly terms: readonly string[];
  readonly model: string;
  readonly limit: number;
  readonly filter: RetrievalFilter;
}

export interface GraphSearchInput {
  readonly terms: readonly string[];
  readonly limit: number;
  readonly filter: RetrievalFilter;
}

/** Read side of the hybrid index. Every arm applies the filter before ranking. */
export interface RetrievalIndexPort {
  denseSearch(input: DenseSearchInput): Promise<RankedCandidate[]>;
  lexicalSearch(input: LexicalSearchInput): Promise<RankedCandidate[]>;
  /** Deterministic entity-graph expansion over the same corpus. Optional arm. */
  graphSearch?(input: GraphSearchInput): Promise<RankedCandidate[]>;
  loadChunks(chunkIds: readonly string[]): Promise<RetrievalChunk[]>;
}

export interface RerankInput {
  readonly query: string;
  readonly documents: readonly string[];
  readonly topN: number;
  readonly signal?: AbortSignal;
}

export interface RerankResult {
  /** Zero-based index into RerankInput.documents. */
  readonly index: number;
  readonly score: number;
}

export interface RerankPort {
  readonly model: string;
  rerank(input: RerankInput): Promise<RerankResult[]>;
}

/** Write side of the index, owned by the ingest workflow. */
export interface RetrievalIngestPort {
  upsertDocument(input: {
    readonly ownerId: string;
    readonly title: string;
    readonly sourceUri: string | null;
    readonly language: string;
    readonly contentHash: string;
  }): Promise<string>;
  replaceChunks(input: {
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
  }): Promise<void>;
  refreshIndexMeta(embeddingModel: string): Promise<void>;
}
`;
}

function policyContent(): string {
  return `/**
 * Retrieval policy.
 *
 * These are product decisions, not per-request tuning knobs. A caller may ask
 * for fewer results, never for deeper retrieval or a different fusion constant.
 */
export const RETRIEVAL_LIMITS = {
  /** Candidates requested from each arm before fusion. */
  armLimit: 50,
  /** Fused candidates considered by the reranker. */
  rerankLimit: 50,
  /** Passages returned by default. */
  topN: 8,
  /** Hard ceiling for a caller-selected result count. */
  maxTopN: 20,
  /** RRF constant from the retrieval design contract. */
  rrfK: 60,
  /** BM25 term saturation. */
  bm25K1: 1.2,
  /** BM25 document-length normalization. */
  bm25B: 0.75,
} as const;

export const MAX_QUERY_LENGTH = 512;
export const MAX_DOCUMENT_TITLE_LENGTH = 200;
export const MAX_CHUNKS_PER_DOCUMENT = 500;
export const MAX_CONTEXT_CHARS = 2_000;

export function clampTopN(value: number | undefined): number {
  if (value === undefined) return RETRIEVAL_LIMITS.topN;
  if (!Number.isInteger(value) || value < 1) throw new Error("topN must be a positive integer");
  return Math.min(value, RETRIEVAL_LIMITS.maxTopN);
}

export function requireQuery(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) throw new Error("A retrieval query is required");
  if (trimmed.length > MAX_QUERY_LENGTH) {
    throw new Error(\`A retrieval query is limited to \${MAX_QUERY_LENGTH} characters\`);
  }
  return trimmed;
}
`;
}

function serviceContent(mode: ProjectMode): string {
  return `import {
  chunkDocument,
  fuseRankedLists,
  queryTerms,
  termFrequencies,
  tokenizeForLexical,
  type RankedList,
  type RetrievalChunk,
  type RetrievalFilter,
  type RetrievalHit,
} from "${moduleSpecifier(mode)}";
import type {
  EmbeddingPort,
  RerankPort,
  RetrievalIndexPort,
  RetrievalIngestPort,
} from "./ports";
import {
  MAX_CHUNKS_PER_DOCUMENT,
  MAX_CONTEXT_CHARS,
  RETRIEVAL_LIMITS,
  clampTopN,
  requireQuery,
} from "./policy";

export interface RetrievalServiceDependencies {
  readonly embedding: EmbeddingPort;
  readonly index: RetrievalIndexPort;
  readonly ingest: RetrievalIngestPort;
  readonly reranker?: RerankPort;
}

export interface SearchInput {
  readonly query: string;
  readonly filter: RetrievalFilter;
  readonly topN?: number;
  readonly signal?: AbortSignal;
}

export type RetrievalArmName = "dense" | "lexical" | "graph";

export interface SearchResult {
  readonly hits: readonly RetrievalHit[];
  /**
   * Arms that failed for this request. A degraded arm never fails the search
   * while another arm produced candidates; callers surface the list so a
   * silently missing arm cannot look like an empty corpus.
   */
  readonly degradedArms: readonly RetrievalArmName[];
}

export interface IngestDocumentInput {
  readonly ownerId: string;
  readonly title: string;
  readonly text: string;
  readonly language: string;
  readonly sourceUri?: string | null;
  readonly signal?: AbortSignal;
}

export interface IngestDocumentResult {
  readonly documentId: string;
  readonly chunks: number;
}

async function digest(input: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createRetrievalService(dependencies: RetrievalServiceDependencies) {
  const { embedding, index, ingest, reranker } = dependencies;

  async function search(input: SearchInput): Promise<SearchResult> {
    const query = requireQuery(input.query);
    const topN = clampTopN(input.topN);
    const terms = queryTerms(query);
    const degradedArms: RetrievalArmName[] = [];
    const lists: RankedList[] = [];

    const embeddingResult = await Promise.resolve()
      .then(() => embedding.embedQuery(query, input.signal))
      .then(
        (value) => ({ ok: true as const, value }),
        () => ({ ok: false as const }),
      );
    const [lexicalSettled, graphSettled] = await Promise.allSettled([
      index.lexicalSearch({
        terms,
        model: embedding.model,
        limit: RETRIEVAL_LIMITS.armLimit,
        filter: input.filter,
      }),
      index.graphSearch?.({
        terms,
        limit: RETRIEVAL_LIMITS.armLimit,
        filter: input.filter,
      }) ?? Promise.resolve([]),
    ]);
    if (lexicalSettled.status === "rejected") degradedArms.push("lexical");
    if (graphSettled.status === "rejected") degradedArms.push("graph");
    const lexicalResult = lexicalSettled.status === "fulfilled" ? lexicalSettled.value : [];
    const graphResult = graphSettled.status === "fulfilled" ? graphSettled.value : [];

    if (embeddingResult.ok) {
      try {
        const dense = await index.denseSearch({
          embedding: embeddingResult.value,
          model: embedding.model,
          limit: RETRIEVAL_LIMITS.armLimit,
          filter: input.filter,
        });
        lists.push({ arm: "dense", candidates: dense });
      } catch {
        degradedArms.push("dense");
      }
    } else {
      degradedArms.push("dense");
    }
    lists.push({ arm: "lexical", candidates: lexicalResult });
    lists.push({ arm: "graph", candidates: graphResult });

    const fused = fuseRankedLists(lists, RETRIEVAL_LIMITS.rrfK);
    if (fused.length === 0) {
      if (!embeddingResult.ok) throw new Error("Every retrieval arm is unavailable");
      return { hits: [], degradedArms };
    }

    const candidates = fused.slice(0, RETRIEVAL_LIMITS.rerankLimit);
    const chunks = new Map(
      (await index.loadChunks(candidates.map((candidate) => candidate.chunkId))).map((chunk) => [
        chunk.chunkId,
        chunk,
      ]),
    );
    const available = candidates.filter((candidate) => chunks.has(candidate.chunkId));

    let order = available.map((candidate) => candidate.chunkId);
    let scores = new Map(available.map((candidate) => [candidate.chunkId, candidate.rrfScore]));
    if (reranker && available.length > 1) {
      try {
        const reranked = await reranker.rerank({
          query,
          documents: available.map((candidate) => {
            const chunk = chunks.get(candidate.chunkId) as RetrievalChunk;
            return chunk.content.slice(0, MAX_CONTEXT_CHARS);
          }),
          topN,
          signal: input.signal,
        });
        const rerankedOrder = reranked
          .filter((entry) => entry.index >= 0 && entry.index < available.length)
          .map((entry) => available[entry.index]!.chunkId);
        if (rerankedOrder.length > 0) {
          const seen = new Set(rerankedOrder);
          order = [...rerankedOrder, ...order.filter((chunkId) => !seen.has(chunkId))];
          scores = new Map(
            reranked.map((entry) => [available[entry.index]!.chunkId, entry.score] as const),
          );
        }
      } catch {
        // A reranker outage degrades to fused order; fusion already ranked.
      }
    }

    const byId = new Map(available.map((candidate) => [candidate.chunkId, candidate]));
    const hits: RetrievalHit[] = [];
    for (const chunkId of order.slice(0, topN)) {
      const chunk = chunks.get(chunkId);
      const candidate = byId.get(chunkId);
      if (!chunk || !candidate) continue;
      hits.push({
        chunk,
        score: scores.get(chunkId) ?? candidate.rrfScore,
        denseRank: candidate.denseRank ?? null,
        lexicalRank: candidate.lexicalRank ?? null,
        graphRank: candidate.graphRank ?? null,
      });
    }
    return { hits, degradedArms };
  }

  async function ingestDocument(input: IngestDocumentInput): Promise<IngestDocumentResult> {
    const title = input.title.trim();
    if (!title) throw new Error("A document title is required");
    const contentHash = await digest(input.text);
    const documentId = await ingest.upsertDocument({
      ownerId: input.ownerId,
      title,
      sourceUri: input.sourceUri ?? null,
      language: input.language,
      contentHash,
    });
    const pieces = chunkDocument(input.text).slice(0, MAX_CHUNKS_PER_DOCUMENT);
    if (pieces.length === 0) return { documentId, chunks: 0 };
    const vectors = await embedding.embedDocuments(
      pieces.map((piece) => piece.content),
      input.signal,
    );
    if (vectors.length !== pieces.length) throw new Error("Embedding count does not match chunks");
    const chunks = [];
    for (const [position, piece] of pieces.entries()) {
      chunks.push({
        ...piece,
        contextualizedContent: \`\${title} > \${piece.sectionPath || "document"}\\n\${piece.content}\`,
        contentHash: await digest(piece.content),
        embedding: vectors[position]!,
        terms: termFrequencies(tokenizeForLexical(piece.content)),
      });
    }
    await ingest.replaceChunks({
      documentId,
      embeddingModel: embedding.model,
      chunks,
    });
    await ingest.refreshIndexMeta(embedding.model);
    return { documentId, chunks: pieces.length };
  }

  return { search, ingestDocument };
}

export type RetrievalService = ReturnType<typeof createRetrievalService>;
`;
}

function indexContent(): string {
  return `export {
  type DenseSearchInput,
  type EmbeddingPort,
  type GraphSearchInput,
  type LexicalSearchInput,
  type RerankInput,
  type RerankPort,
  type RerankResult,
  type RetrievalIndexPort,
  type RetrievalIngestPort,
} from "./ports";
export {
  MAX_CHUNKS_PER_DOCUMENT,
  MAX_CONTEXT_CHARS,
  MAX_QUERY_LENGTH,
  RETRIEVAL_LIMITS,
  clampTopN,
  requireQuery,
} from "./policy";
export {
  createRetrievalService,
  type IngestDocumentInput,
  type IngestDocumentResult,
  type RetrievalArmName,
  type RetrievalService,
  type RetrievalServiceDependencies,
  type SearchInput,
  type SearchResult,
} from "./retrieval-service";
`;
}

export function retrievalServiceFiles(mode: ProjectMode): TemplateFile[] {
  const root = serviceRoot(mode);
  return [
    file(`${root}/ports.ts`, portsContent(mode)),
    file(`${root}/policy.ts`, policyContent()),
    file(`${root}/retrieval-service.ts`, serviceContent(mode)),
    file(`${root}/index.ts`, indexContent()),
  ];
}
