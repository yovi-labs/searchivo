/** Document identifier. Numbers must be finite; strings must be nonempty. */
export type DocumentId = string | number;
/** String keys whose values are assignable to V. */
export type KeysOfType<T, V> = Extract<
  { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T],
  string
>;
/** Positive finite multiplier for an indexed field. */
export interface FieldOptions {
  readonly boost?: number;
}
/** Which query tokens match dictionary terms by prefix. "last" suits search-as-you-type. */
export type PrefixMode = "last" | "all";
/** Prefix matching limits. Prefix hits score `weight` times an exact hit. */
export interface PrefixOptions {
  /** Default "last": only the final token, and only while the query does not end in a space. */
  readonly mode?: PrefixMode;
  /** Shortest prefix (in characters) that expands; default 2. */
  readonly minLength?: number;
  /** Most frequent dictionary terms kept per prefix, in [1, 1024]; default 32. */
  readonly maxExpansions?: number;
  /** Score multiplier in (0, 1]; default 0.5. */
  readonly weight?: number;
}
/** Per-query options; they override the engine's configured defaults. */
export interface SearchOptions {
  /** Prefix matching for this query; false disables a configured default. */
  readonly prefix?: PrefixMode | PrefixOptions | false;
  /** Extra dictionary terms to match with a score multiplier, such as fuzzy corrections. */
  readonly expansions?: ReadonlyMap<string, number>;
}
/** Configuration copied at construction. Only string-valued fields are searchable. */
export interface SearchConfig<T> {
  readonly id: KeysOfType<T, DocumentId>;
  readonly fields: Partial<Record<KeysOfType<T, string>, FieldOptions>>;
  /** Optional per-term, per-field scorer; return a finite nonnegative score. */
  readonly ranking?: RankingStrategy;
  /** Treat "é" and "e" as equal in documents and queries. Default false. */
  readonly foldDiacritics?: boolean;
  /** Default prefix matching for every search; off unless set. */
  readonly prefix?: PrefixMode | PrefixOptions;
}
/** Statistics for one matched term in one field. No explanation metadata is allocated. */
export interface RankingContext {
  readonly frequency: number;
  readonly documentFrequency: number;
  readonly documentCount: number;
  readonly fieldLength: number;
  readonly averageFieldLength: number;
  readonly boost: number;
}
/** Pure per-field scoring function. Called only for positive term frequencies. */
export type RankingStrategy = (context: RankingContext) => number;
/** One matched term/field contribution, allocated only when a score observer is supplied. */
export interface ScoreContribution {
  readonly id: DocumentId;
  readonly field: string;
  readonly term: string;
  readonly boost: number;
  readonly frequency: number;
  readonly score: number;
}
/** A ranked hit; document is a frozen shallow snapshot. Nested values remain caller-owned. */
export interface SearchResult<T> {
  readonly id: DocumentId;
  readonly document: Readonly<T>;
  readonly score: number;
}
/** Current index counts, returned as a detached snapshot. */
export interface IndexStats {
  readonly documents: number;
  readonly terms: number;
  readonly postings: number;
}
/** Synchronous local index. Batches are validated completely before mutation. */
export interface SearchEngine<T> {
  /** Monotonic mutation revision for optional derived indexes. */
  version(): number;
  /** Tokenize text exactly as this engine does (including accent folding). */
  tokenize(text: string): readonly string[];
  /** Changes only when a dictionary term appears or disappears; cheaper to watch than version(). */
  vocabularyVersion(): number;
  /** Iterate normalized dictionary terms; do not mutate the engine during iteration. */
  vocabulary(): Iterable<string>;
  /** Add documents; duplicate IDs within the batch or index reject the whole batch. */
  add(documents: readonly T[]): void;
  /** Insert or replace documents; duplicate batch IDs reject. Replacements retain tie order. */
  upsert(documents: readonly T[]): void;
  /** Remove an ID, returning whether it existed. */
  remove(id: DocumentId): boolean;
  /** Clear all index data and reset insertion order. */
  clear(): void;
  /** OR query, exact unless prefix/expansions apply. Repeated terms count once; ties follow insertion order. */
  search(
    query: string,
    observe?: (contribution: ScoreContribution) => void,
    options?: SearchOptions,
  ): readonly SearchResult<T>[];
  /** Return current document, dictionary and term/document posting counts. */
  stats(): IndexStats;
}
