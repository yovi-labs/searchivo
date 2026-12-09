import { tokenize } from "./tokenize.js";
import type {
  DocumentId,
  PrefixMode,
  PrefixOptions,
  SearchConfig,
  SearchEngine,
  SearchResult,
} from "./types.js";

interface Prefix {
  mode: PrefixMode;
  minLength: number;
  maxExpansions: number;
  weight: number;
}
function resolvePrefix(
  value: PrefixMode | PrefixOptions | false | undefined,
): Prefix | undefined {
  if (value === undefined || value === false) return undefined;
  const o: PrefixOptions = typeof value === "string" ? { mode: value } : value;
  const prefix = {
    mode: o.mode ?? "last",
    minLength: o.minLength ?? 2,
    maxExpansions: o.maxExpansions ?? 32,
    weight: o.weight ?? 0.5,
  };
  if (prefix.mode !== "last" && prefix.mode !== "all")
    throw new Error('prefix mode must be "last" or "all"');
  if (!Number.isSafeInteger(prefix.minLength) || prefix.minLength < 1)
    throw new Error("prefix minLength must be a positive integer");
  if (
    !Number.isSafeInteger(prefix.maxExpansions) ||
    prefix.maxExpansions < 1 ||
    prefix.maxExpansions > 1024
  )
    throw new Error("prefix maxExpansions must be an integer in [1, 1024]");
  if (!(prefix.weight > 0 && prefix.weight <= 1))
    throw new Error("prefix weight must be in (0, 1]");
  return prefix;
}

interface Entry<T> {
  document: Readonly<T>;
  terms: Map<string, number[]>;
  lengths: number[];
  order: number;
}

/** Create a portable inverted index with atomic add/upsert and weighted term-frequency ranking. */
export function createSearchEngine<T>(
  config: SearchConfig<T>,
  initial: readonly T[] = [],
): SearchEngine<T> {
  if (typeof config.id !== "string" || config.id.length === 0)
    throw new Error("id must name a document field");
  const idField = config.id;
  const fields = Object.entries(config.fields) as [
    string,
    { boost?: number },
  ][];
  if (fields.length === 0)
    throw new Error("fields must contain at least one searchable string field");
  const boosts = fields.map(([field, options]) => {
    const boost = options.boost ?? 1;
    if (!Number.isFinite(boost) || boost <= 0)
      throw new Error(`boost for ${field} must be finite and positive`);
    return boost;
  });
  const fold = config.foldDiacritics === true;
  const analyze = (text: string) => tokenize(text, { foldDiacritics: fold });
  const defaultPrefix = resolvePrefix(config.prefix);
  const documents = new Map<DocumentId, Entry<T>>();
  const ranking = config.ranking;
  const totalLengths = fields.map(() => 0);
  const index = new Map<string, Map<DocumentId, number[]>>();
  let order = 0;
  let postingCount = 0;
  let version = 0;
  let vocabularyVersion = 0;
  let sorted: string[] = [];
  let sortedVersion = -1;

  function prepare(
    batch: readonly T[],
    replace: boolean,
  ): Map<DocumentId, Entry<T>> {
    const prepared = new Map<DocumentId, Entry<T>>();
    for (const source of batch) {
      const document = Object.freeze({ ...source });
      const id = document[idField];
      if (!(
        (typeof id === "string" && id.length > 0) ||
        (typeof id === "number" && Number.isFinite(id))
      ))
        throw new Error(
          "document ID must be a nonempty string or finite number",
        );
      if (prepared.has(id) || (!replace && documents.has(id)))
        throw new Error(`duplicate document ID: ${id}`);
      const terms = new Map<string, number[]>();
      const lengths: number[] = [];
      fields.forEach(([field], fieldIndex) => {
        const value: unknown = document[field as keyof T];
        if (typeof value !== "string")
          throw new Error(
            `document ${id}: searchable field ${field} must be a string`,
          );
        const tokens = analyze(value);
        lengths.push(tokens.length);
        for (const token of tokens) {
          let frequencies = terms.get(token);
          if (!frequencies) {
            frequencies = fields.map(() => 0);
            terms.set(token, frequencies);
          }
          frequencies[fieldIndex] = frequencies[fieldIndex]! + 1;
        }
      });
      prepared.set(id, { document, terms, lengths, order: 0 });
    }
    return prepared;
  }

  // Terms dropped while replacing documents; re-added terms are not a vocabulary change.
  const dropped = new Set<string>();
  let replacing = false;
  function remove(id: DocumentId): boolean {
    const existing = documents.get(id);
    if (!existing) return false;
    for (const term of existing.terms.keys()) {
      const postings = index.get(term)!;
      postings.delete(id);
      postingCount--;
      if (postings.size === 0) {
        index.delete(term);
        if (replacing) dropped.add(term);
        else vocabularyVersion++;
      }
    }
    documents.delete(id);
    version++;
    existing.lengths.forEach((length, i) => {
      totalLengths[i] = totalLengths[i]! - length;
    });
    return true;
  }

  function mutate(batch: readonly T[], replace: boolean): void {
    const prepared = prepare(batch, replace);
    replacing = true;
    for (const [id, entry] of prepared) {
      entry.order = documents.get(id)?.order ?? order++;
      remove(id);
      documents.set(id, entry);
      version++;
      entry.lengths.forEach((length, i) => {
        totalLengths[i] = totalLengths[i]! + length;
      });
      for (const [term, frequencies] of entry.terms) {
        let postings = index.get(term);
        if (!postings) {
          postings = new Map();
          index.set(term, postings);
          if (!dropped.delete(term)) vocabularyVersion++;
        }
        postings.set(id, frequencies);
        postingCount++;
      }
    }
    replacing = false;
    if (dropped.size > 0) {
      vocabularyVersion++;
      dropped.clear();
    }
  }

  const engine: SearchEngine<T> = {
    version() {
      return version;
    },
    tokenize: analyze,
    vocabularyVersion() {
      return vocabularyVersion;
    },
    vocabulary() {
      return index.keys();
    },
    add(batch) {
      mutate(batch, false);
    },
    upsert(batch) {
      mutate(batch, true);
    },
    remove,
    clear() {
      documents.clear();
      index.clear();
      vocabularyVersion++;
      postingCount = 0;
      order = 0;
      version++;
      totalLengths.fill(0);
    },
    stats() {
      return {
        documents: documents.size,
        terms: index.size,
        postings: postingCount,
      };
    },
    search(query, observe, options) {
      const raw = analyze(query);
      const weights = new Map<string, number>();
      for (const term of raw) weights.set(term, 1);
      const prefix =
        options?.prefix === undefined
          ? defaultPrefix
          : resolvePrefix(options.prefix);
      if (prefix && raw.length > 0) {
        if (sortedVersion !== vocabularyVersion) {
          sorted = [...index.keys()].sort();
          sortedVersion = vocabularyVersion;
        }
        // "last" means the user is still typing: the query ends inside a token.
        const typing = /[\p{L}\p{N}\p{M}]$/u.test(query);
        const targets =
          prefix.mode === "all"
            ? [...weights.keys()]
            : typing
              ? [raw.at(-1)!]
              : [];
        for (const target of targets) {
          if ([...target].length < prefix.minLength) continue;
          let low = 0,
            high = sorted.length;
          while (low < high) {
            const middle = (low + high) >>> 1;
            if (sorted[middle]! < target) low = middle + 1;
            else high = middle;
          }
          const found: string[] = [];
          for (; low < sorted.length && sorted[low]!.startsWith(target); low++)
            if (sorted[low] !== target) found.push(sorted[low]!);
          if (found.length > prefix.maxExpansions)
            // Stable sort keeps alphabetical order among equally frequent terms.
            found.sort((a, b) => index.get(b)!.size - index.get(a)!.size);
          for (const term of found.slice(0, prefix.maxExpansions))
            weights.set(term, Math.max(weights.get(term) ?? 0, prefix.weight));
        }
      }
      for (const [term, weight] of options?.expansions ?? []) {
        if (!Number.isFinite(weight) || weight <= 0)
          throw new Error("expansion weight must be finite and positive");
        weights.set(term, Math.max(weights.get(term) ?? 0, weight));
      }
      const scores = new Map<DocumentId, number>();
      for (const [term, weight] of weights) {
        const postings = index.get(term);
        if (!postings) continue;
        for (const [id, frequencies] of postings) {
          let score = scores.get(id) ?? 0;
          for (let i = 0; i < frequencies.length; i++) {
            const frequency = frequencies[i]!;
            if (frequency === 0) continue;
            let contribution = ranking
              ? ranking({
                  frequency,
                  documentFrequency: postings.size,
                  documentCount: documents.size,
                  fieldLength: documents.get(id)!.lengths[i]!,
                  averageFieldLength: totalLengths[i]! / documents.size,
                  boost: boosts[i]!,
                })
              : frequency * boosts[i]!;
            if (!Number.isFinite(contribution) || contribution < 0)
              throw new Error("ranking must return a finite nonnegative score");
            contribution *= weight;
            score += contribution;
            observe?.({
              id,
              field: fields[i]![0],
              term,
              boost: boosts[i]!,
              frequency,
              score: contribution,
            });
          }
          if (!Number.isFinite(score))
            throw new Error(
              "ranking total overflowed; reduce boosts or scoring magnitude",
            );
          scores.set(id, score);
        }
      }
      const ranked: { result: SearchResult<T>; order: number }[] = [];
      for (const [id, score] of scores) {
        const entry = documents.get(id)!;
        ranked.push({
          result: { id, score, document: entry.document },
          order: entry.order,
        });
      }
      ranked.sort(
        (a, b) => b.result.score - a.result.score || a.order - b.order,
      );
      return ranked.map((item) => item.result);
    },
  };
  engine.add(initial);
  return engine;
}
