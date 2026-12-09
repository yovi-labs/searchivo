import type {
  ScoreContribution,
  SearchEngine,
  SearchOptions,
  SearchResult,
} from "./types.js";
/** Explicit explanation output. Timings include instrumentation overhead. */
export interface SearchExplanation<T> {
  readonly normalizedQuery: string;
  readonly tokens: readonly string[];
  readonly expandedTerms: readonly string[];
  readonly results: readonly SearchResult<T>[];
  readonly contributions: readonly ScoreContribution[];
  readonly timings: {
    readonly normalizationMs: number;
    readonly instrumentedSearchMs: number;
  };
}
/** Explain an actual engine query. Pass fuzzy `expansions` as `search.expansions` to explain corrected retrieval. */
export function explainSearch<T>(
  engine: SearchEngine<T>,
  query: string,
  options: {
    readonly expandedTerms?: readonly string[];
    /** Search options to explain, such as prefix matching or fuzzy expansions. */
    readonly search?: SearchOptions;
    readonly now?: () => number;
  } = {},
): SearchExplanation<T> {
  const now = options.now ?? Date.now;
  const start = now();
  const normalizedQuery = query.normalize("NFKC").toLowerCase();
  const tokens = [...new Set(engine.tokenize(query))];
  const expandedTerms = options.expandedTerms ?? tokens;
  const normalized = now();
  const contributions: ScoreContribution[] = [];
  const results = engine.search(
    options.expandedTerms ? expandedTerms.join(" ") : query,
    (contribution) => contributions.push(contribution),
    options.search,
  );
  const complete = now();
  return {
    normalizedQuery,
    tokens,
    expandedTerms: [...expandedTerms],
    results,
    contributions,
    timings: {
      normalizationMs: normalized - start,
      instrumentedSearchMs: complete - normalized,
    },
  };
}
