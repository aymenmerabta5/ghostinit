import { describe, expect, test } from "bun:test";
import { retrievalDomainFiles } from "../../src/templates/retrieval/domain.js";
import { executeGeneratedModule } from "../helpers/generated-retrieval-harness.js";

const files = retrievalDomainFiles("monorepo");
const source = (name: string): string =>
  files.find((entry) => entry.path.endsWith(`/${name}.ts`))?.content ?? "";

interface TokenizeModule {
  LEXICAL_TOKENIZER_VERSION: string;
  tokenizeForLexical(input: string): string[];
  queryTerms(input: string, maximum?: number): string[];
  termFrequencies(tokens: readonly string[]): Map<string, number>;
}

interface FusedCandidate {
  chunkId: string;
  rrfScore: number;
  denseRank?: number;
  lexicalRank?: number;
  graphRank?: number;
}

interface FusionModule {
  DEFAULT_RRF_K: number;
  fuseRankedLists(
    lists: readonly {
      arm: "dense" | "lexical" | "graph";
      candidates: readonly { chunkId: string; score: number; rank: number }[];
      weight?: number;
    }[],
    k?: number,
  ): FusedCandidate[];
}

interface ChunkModule {
  estimateTokens(text: string): number;
  chunkDocument(
    text: string,
    options?: { maxTokens?: number; overlapTokens?: number },
  ): { index: number; sectionPath: string; content: string; tokenCount: number }[];
}

describe("generated retrieval domain", () => {
  test("tokenizer folds diacritics, keeps digits and survives Arabic", () => {
    const tokenize = executeGeneratedModule<TokenizeModule>(source("tokenize"), [
      "LEXICAL_TOKENIZER_VERSION",
      "tokenizeForLexical",
      "queryTerms",
      "termFrequencies",
    ]);
    expect(tokenize.LEXICAL_TOKENIZER_VERSION).toBe("lexical-fold-v1");
    expect(tokenize.tokenizeForLexical("Paracétamol 500 mg")).toEqual(["paracetamol", "500", "mg"]);
    // A single digit is meaningful; a single letter is dropped.
    expect(tokenize.tokenizeForLexical("2 fois par jour x")).toEqual(["2", "fois", "par", "jour"]);
    expect(tokenize.tokenizeForLexical("باراسيتامول")).toEqual(["باراسيتامول"]);
    expect(tokenize.queryTerms("dose dose 2 fois", 3)).toEqual(["dose", "2", "fois"]);
    expect([...tokenize.termFrequencies(["a", "a", "b"])]).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
  });

  test("RRF fuses rank positions across arms and keeps the strongest arm detail", () => {
    const fusion = executeGeneratedModule<FusionModule>(source("fusion"), ["fuseRankedLists"]);
    const fused = fusion.fuseRankedLists([
      {
        arm: "dense",
        candidates: [
          { chunkId: "a", score: 0.9, rank: 1 },
          { chunkId: "b", score: 0.8, rank: 2 },
        ],
      },
      {
        arm: "lexical",
        candidates: [
          { chunkId: "b", score: 12, rank: 1 },
          { chunkId: "c", score: 10, rank: 2 },
        ],
      },
      { arm: "graph", candidates: [{ chunkId: "c", score: 5, rank: 2 }] },
    ]);
    expect(fused.map((entry) => entry.chunkId)).toEqual(["b", "c", "a"]);
    expect(fused[0]).toMatchObject({ chunkId: "b", denseRank: 2, lexicalRank: 1 });
    // 1/62 + 1/61 for b; 1/62 + 1/62 for c.
    expect(fused[0]!.rrfScore).toBeCloseTo(1 / 62 + 1 / 61, 12);
    expect(fused[1]!.rrfScore).toBeCloseTo(2 / 62, 12);
  });

  test("RRF counts duplicate arm entries while keeping the best rank", () => {
    const fusion = executeGeneratedModule<FusionModule>(source("fusion"), ["fuseRankedLists"]);
    const fused = fusion.fuseRankedLists([
      {
        arm: "dense",
        candidates: [
          { chunkId: "a", score: 0.5, rank: 5 },
          { chunkId: "a", score: 0.9, rank: 1 },
        ],
      },
    ]);
    expect(fused).toHaveLength(1);
    expect(fused[0]).toMatchObject({ chunkId: "a", denseRank: 1 });
    expect(fused[0]!.rrfScore).toBeCloseTo(1 / 65 + 1 / 61, 12);
  });

  test("RRF rejects an invalid k, a negative weight and a non-finite weight", () => {
    const fusion = executeGeneratedModule<FusionModule>(source("fusion"), ["fuseRankedLists"]);
    expect(() => fusion.fuseRankedLists([], -1)).toThrow("non-negative integer");
    expect(() => fusion.fuseRankedLists([], 1.5)).toThrow("non-negative integer");
    expect(() =>
      fusion.fuseRankedLists([
        { arm: "dense", candidates: [{ chunkId: "a", score: 1, rank: 1 }], weight: -1 },
      ]),
    ).toThrow("non-negative finite");
    expect(() =>
      fusion.fuseRankedLists([
        { arm: "dense", candidates: [{ chunkId: "a", score: 1, rank: 1 }], weight: Number.NaN },
      ]),
    ).toThrow("non-negative finite");
    // A zero-weight arm contributes nothing.
    expect(
      fusion.fuseRankedLists([
        { arm: "dense", candidates: [{ chunkId: "a", score: 1, rank: 1 }], weight: 0 },
      ]),
    ).toEqual([]);
  });

  test("chunker splits on heading structure and keeps a heading trail", () => {
    const chunker = executeGeneratedModule<ChunkModule>(source("chunk"), [
      "chunkDocument",
      "estimateTokens",
    ]);
    const chunks = chunker.chunkDocument(
      ["# One", "alpha beta", "", "## Two", "gamma", "", "## Three", "delta"].join("\n"),
    );
    expect(chunks.map((chunk) => chunk.sectionPath)).toEqual(["One", "One > Two", "One > Three"]);
    expect(chunks.map((chunk) => chunk.index)).toEqual([0, 1, 2]);
    expect(chunks[0]!.content).toContain("alpha beta");
    expect(chunker.estimateTokens("abcd")).toBe(1);
  });

  test("chunker packs an oversized section with overlap and is deterministic", () => {
    const chunker = executeGeneratedModule<ChunkModule>(source("chunk"), ["chunkDocument"]);
    const longSection = [
      "# Big",
      ...Array.from({ length: 60 }, (_, i) => `line ${i} ${"x".repeat(60)}`),
    ].join("\n");
    const first = chunker.chunkDocument(longSection, { maxTokens: 100, overlapTokens: 20 });
    const second = chunker.chunkDocument(longSection, { maxTokens: 100, overlapTokens: 20 });
    expect(first.length).toBeGreaterThan(1);
    expect(first).toEqual(second);
    expect(first.every((chunk) => chunk.tokenCount <= 100)).toBe(true);
    expect(first.every((chunk) => chunk.sectionPath === "Big")).toBe(true);
    // Overlap: consecutive chunks share at least one line.
    const lines = (content: string) => new Set(content.split("\n"));
    const overlap = [...lines(first[0]!.content)].some((line) =>
      lines(first[1]!.content).has(line),
    );
    expect(overlap).toBe(true);
  });

  test("chunker rejects an undersized window and an invalid overlap", () => {
    const chunker = executeGeneratedModule<ChunkModule>(source("chunk"), ["chunkDocument"]);
    expect(() => chunker.chunkDocument("x", { maxTokens: 32 })).toThrow(">= 64");
    expect(() => chunker.chunkDocument("x", { maxTokens: 100, overlapTokens: 100 })).toThrow(
      "below maxTokens",
    );
    expect(() => chunker.chunkDocument("x", { maxTokens: 100, overlapTokens: -1 })).toThrow(
      "below maxTokens",
    );
  });
});
