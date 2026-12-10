// @allow-long 300: one renderer emits the retrieval domain contracts, analyzer, fusion and chunker as a coherent set
import { file, type TemplateFile } from "../shared.js";
import type { ProjectMode } from "../../lib/addons.js";

function moduleRoot(mode: ProjectMode): string {
  return mode === "monorepo" ? "packages/modules/src/retrieval" : "src/server/modules/retrieval";
}

function contractsContent(): string {
  return `/**
 * Retrieval domain contracts.
 *
 * Every record here is plain data: no database driver, HTTP client or framework
 * type crosses this boundary. Adapters in \`packages/api\` map their rows into
 * these shapes, so the ranking and chunking rules stay testable in isolation.
 */

/** Authorization and narrowing applied inside every retrieval arm. */
export interface RetrievalFilter {
  /** Row owner. An arm must never return another owner's chunk. */
  readonly ownerId: string;
  readonly documentIds?: readonly string[];
  readonly languages?: readonly string[];
}

/** One arm's candidate with its one-based rank inside that arm. */
export interface RankedCandidate {
  readonly chunkId: string;
  readonly score: number;
  readonly rank: number;
}

/** The stored passage an id resolves to. */
export interface RetrievalChunk {
  readonly chunkId: string;
  readonly documentId: string;
  readonly title: string;
  readonly sectionPath: string;
  readonly content: string;
  readonly language: string;
}

/** A fused, optionally reranked result returned to the transport layer. */
export interface RetrievalHit {
  readonly chunk: RetrievalChunk;
  readonly score: number;
  readonly denseRank: number | null;
  readonly lexicalRank: number | null;
  readonly graphRank: number | null;
}
`;
}

function tokenizeContent(): string {
  return `/**
 * Lexical analyzer shared by indexing and querying.
 *
 * A term that is stored must be findable with the same tokenizer, so both sides
 * call this function. It folds diacritics (\`paracétamol\` matches
 * \`paracetamol\`), keeps digits because strengths and codes matter, and uses
 * Unicode letter/number classes so non-Latin scripts survive unchanged.
 *
 * Bump \`LEXICAL_TOKENIZER_VERSION\` whenever this file changes: existing
 * postings are then stale and must be re-tokenized by the ingest path.
 */

export const LEXICAL_TOKENIZER_VERSION = "lexical-fold-v1";

const MIN_TERM_LENGTH = 2;
const MAX_TERM_LENGTH = 48;
const TERM_PATTERN = /[\\p{L}\\p{N}]+/gu;

export function tokenizeForLexical(input: string): string[] {
  const folded = input
    .normalize("NFKD")
    .replace(/\\p{M}+/gu, "")
    .toLowerCase();
  const terms: string[] = [];
  for (const match of folded.matchAll(TERM_PATTERN)) {
    const term = match[0];
    if (term.length > MAX_TERM_LENGTH) continue;
    // A single digit carries meaning ("2 fois par jour"); a lone letter does not.
    if (term.length < MIN_TERM_LENGTH && !/^\\p{N}+$/u.test(term)) continue;
    terms.push(term);
  }
  return terms;
}

/** Deduplicate query terms while preserving the caller's order. */
export function queryTerms(input: string, maximum = 32): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of tokenizeForLexical(input)) {
    if (seen.has(term)) continue;
    seen.add(term);
    terms.push(term);
    if (terms.length >= maximum) break;
  }
  return terms;
}

export function termFrequencies(tokens: readonly string[]): Map<string, number> {
  const frequencies = new Map<string, number>();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  return frequencies;
}
`;
}

function fusionContent(): string {
  return `import type { RankedCandidate } from "./contracts";

/**
 * Reciprocal Rank Fusion.
 *
 * RRF combines rank positions, not raw scores, so a cosine similarity and a
 * BM25 score never need a shared scale. \`k = 60\` is the documented starting
 * constant; changing it invalidates a measured baseline, so it is a policy
 * decision rather than a per-request option.
 */

export const DEFAULT_RRF_K = 60;

export type RetrievalArm = "dense" | "lexical" | "graph";

export interface RankedList {
  readonly arm: RetrievalArm;
  readonly candidates: readonly RankedCandidate[];
  /** Multiplier on this list's contribution. Defaults to the measured baseline of 1. */
  readonly weight?: number;
}

export interface FusedCandidate {
  readonly chunkId: string;
  readonly rrfScore: number;
  readonly denseScore?: number;
  readonly denseRank?: number;
  readonly lexicalScore?: number;
  readonly lexicalRank?: number;
  readonly graphScore?: number;
  readonly graphRank?: number;
}

type ArmFields = Pick<
  FusedCandidate,
  "denseScore" | "denseRank" | "lexicalScore" | "lexicalRank" | "graphScore" | "graphRank"
>;

function armFields(arm: RetrievalArm, candidate: RankedCandidate): ArmFields {
  switch (arm) {
    case "dense":
      return { denseScore: candidate.score, denseRank: candidate.rank };
    case "lexical":
      return { lexicalScore: candidate.score, lexicalRank: candidate.rank };
    case "graph":
      return { graphScore: candidate.score, graphRank: candidate.rank };
  }
}

function strongerArmFields(
  arm: RetrievalArm,
  existing: FusedCandidate,
  candidate: RankedCandidate,
): ArmFields {
  switch (arm) {
    case "dense":
      return {
        denseScore: Math.max(existing.denseScore ?? Number.NEGATIVE_INFINITY, candidate.score),
        denseRank: Math.min(existing.denseRank ?? Number.POSITIVE_INFINITY, candidate.rank),
      };
    case "lexical":
      return {
        lexicalScore: Math.max(existing.lexicalScore ?? Number.NEGATIVE_INFINITY, candidate.score),
        lexicalRank: Math.min(existing.lexicalRank ?? Number.POSITIVE_INFINITY, candidate.rank),
      };
    case "graph":
      return {
        graphScore: Math.max(existing.graphScore ?? Number.NEGATIVE_INFINITY, candidate.score),
        graphRank: Math.min(existing.graphRank ?? Number.POSITIVE_INFINITY, candidate.rank),
      };
  }
}

export function fuseRankedLists(lists: readonly RankedList[], k = DEFAULT_RRF_K): FusedCandidate[] {
  if (!Number.isInteger(k) || k < 0) throw new Error("RRF k must be a non-negative integer");
  const fused = new Map<string, FusedCandidate>();

  for (const list of lists) {
    const weight = list.weight ?? 1;
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error("RRF list weight must be a non-negative finite number");
    }
    if (weight === 0) continue;
    for (const candidate of list.candidates) {
      if (!candidate.chunkId) continue;
      const contribution = weight / (k + candidate.rank);
      const existing = fused.get(candidate.chunkId);
      if (!existing) {
        fused.set(candidate.chunkId, {
          chunkId: candidate.chunkId,
          rrfScore: contribution,
          ...armFields(list.arm, candidate),
        });
        continue;
      }
      // A chunk can appear twice from one arm (for example an expanded query
      // variant). Keep the strongest representation while counting both
      // contributions, so rank and score stay truthful.
      fused.set(candidate.chunkId, {
        ...existing,
        ...strongerArmFields(list.arm, existing, candidate),
        rrfScore: existing.rrfScore + contribution,
      });
    }
  }

  return [...fused.values()].sort((left, right) => {
    if (right.rrfScore !== left.rrfScore) return right.rrfScore - left.rrfScore;
    const leftBest = Math.min(
      left.denseRank ?? Infinity,
      left.lexicalRank ?? Infinity,
      left.graphRank ?? Infinity,
    );
    const rightBest = Math.min(
      right.denseRank ?? Infinity,
      right.lexicalRank ?? Infinity,
      right.graphRank ?? Infinity,
    );
    if (leftBest !== rightBest) return leftBest - rightBest;
    return left.chunkId.localeCompare(right.chunkId);
  });
}
`;
}

function chunkContent(): string {
  return `/**
 * Structure-aware chunking.
 *
 * Headings decide the first split, because a section is the smallest unit that
 * keeps its meaning; only oversized sections fall back to sentence packing with
 * overlap. Token counts are estimates (one token per four characters plus word
 * boundaries), which is deliberate: the exact tokenizer belongs to the embedding
 * provider, and this module stays dependency-free.
 */

export interface ChunkOptions {
  readonly maxTokens?: number;
  readonly overlapTokens?: number;
}

export interface DocumentChunk {
  /** Zero-based position inside the document. */
  readonly index: number;
  /** Heading trail, e.g. "4. Effets indésirables > 4.8 Données". */
  readonly sectionPath: string;
  readonly content: string;
  readonly tokenCount: number;
}

const DEFAULT_MAX_TOKENS = 800;
const DEFAULT_OVERLAP_TOKENS = 100;
const HEADING = /^(#{1,6})\\s+(.+)$/;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

interface Section {
  readonly path: string;
  readonly lines: string[];
}

function sections(text: string): Section[] {
  const result: Section[] = [];
  const trail: string[] = [];
  let current: Section = { path: "", lines: [] };
  for (const line of text.split(/\\r?\\n/)) {
    const heading = HEADING.exec(line.trim());
    if (!heading) {
      current.lines.push(line);
      continue;
    }
    if (current.lines.some((entry) => entry.trim() !== "")) result.push(current);
    const depth = heading[1]!.length;
    trail.length = Math.min(trail.length, depth - 1);
    trail[depth - 1] = heading[2]!.trim();
    current = { path: trail.filter(Boolean).join(" > "), lines: [line] };
  }
  if (current.lines.some((entry) => entry.trim() !== "")) result.push(current);
  return result;
}

function packLines(lines: readonly string[], maxTokens: number, overlapTokens: number): string[] {
  const packed: string[] = [];
  let window: string[] = [];
  let windowTokens = 0;
  for (const line of lines) {
    const lineTokens = estimateTokens(line) + 1;
    if (window.length > 0 && windowTokens + lineTokens > maxTokens) {
      packed.push(window.join("\\n").trim());
      const kept: string[] = [];
      let keptTokens = 0;
      for (const entry of [...window].reverse()) {
        const entryTokens = estimateTokens(entry) + 1;
        if (keptTokens + entryTokens > overlapTokens) break;
        kept.unshift(entry);
        keptTokens += entryTokens;
      }
      window = kept;
      windowTokens = keptTokens;
    }
    window.push(line);
    windowTokens += lineTokens;
  }
  if (window.some((entry) => entry.trim() !== "")) packed.push(window.join("\\n").trim());
  return packed.filter((entry) => entry !== "");
}

/**
 * Chunk one document deterministically.
 *
 * Identity is positional on purpose: callers persist \`index\` together with a
 * content hash, so re-chunking a document after an edit updates the rows whose
 * text changed instead of renumbering every later chunk by heading text.
 */
export function chunkDocument(text: string, options: ChunkOptions = {}): DocumentChunk[] {
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  const overlapTokens = options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;
  if (!Number.isInteger(maxTokens) || maxTokens < 64) throw new Error("maxTokens must be >= 64");
  if (!Number.isInteger(overlapTokens) || overlapTokens < 0 || overlapTokens >= maxTokens) {
    throw new Error("overlapTokens must be a non-negative integer below maxTokens");
  }
  const chunks: DocumentChunk[] = [];
  for (const section of sections(text)) {
    for (const content of packLines(section.lines, maxTokens, overlapTokens)) {
      chunks.push({
        index: chunks.length,
        sectionPath: section.path,
        content,
        tokenCount: estimateTokens(content),
      });
    }
  }
  return chunks;
}
`;
}

function barrelContent(): string {
  return `export {
  type RankedCandidate,
  type RetrievalChunk,
  type RetrievalFilter,
  type RetrievalHit,
} from "./contracts";
export {
  LEXICAL_TOKENIZER_VERSION,
  queryTerms,
  termFrequencies,
  tokenizeForLexical,
} from "./tokenize";
export {
  DEFAULT_RRF_K,
  fuseRankedLists,
  type FusedCandidate,
  type RankedList,
  type RetrievalArm,
} from "./fusion";
export { chunkDocument, estimateTokens, type ChunkOptions, type DocumentChunk } from "./chunk";
`;
}

export function retrievalDomainFiles(mode: ProjectMode): TemplateFile[] {
  const root = moduleRoot(mode);
  return [
    file(`${root}/contracts.ts`, contractsContent()),
    file(`${root}/tokenize.ts`, tokenizeContent()),
    file(`${root}/fusion.ts`, fusionContent()),
    file(`${root}/chunk.ts`, chunkContent()),
    file(`${root}/index.ts`, barrelContent()),
  ];
}
