import { normalizeText, tokenize } from "./tokenize.js";
import type { TokenizeOptions } from "./tokenize.js";
import type { PrefixMode } from "./types.js";
/** Must match the engine configuration so highlights agree with search hits. */
export interface HighlightOptions extends TokenizeOptions {
  /** Also highlight words that start with a query token ("last" skips a finished final token). */
  readonly prefix?: PrefixMode | false;
}
/** Half-open original UTF-16 range. Safe to render with text nodes, never HTML. */
export interface HighlightRange {
  readonly start: number;
  readonly end: number;
}
/** Highlight normalized tokens with ranges mapped back through original graphemes.
 * Compatibility expansions may share one original range. Accents stay significant unless
 * foldDiacritics is set.
 */
export function highlight(
  text: string,
  query: string,
  options: HighlightOptions = {},
): readonly HighlightRange[] {
  const tokens = tokenize(query, options);
  const terms = new Set(tokens);
  const prefixes =
    options.prefix === "all"
      ? tokens
      : options.prefix === "last" && /[\p{L}\p{N}\p{M}]$/u.test(query)
        ? tokens.slice(-1)
        : [];
  if (terms.size === 0) return [];
  const ranges: HighlightRange[] = [];
  const starts: number[] = [],
    ends: number[] = [];
  let normalized = "";
  for (const part of new Intl.Segmenter("und", {
    granularity: "grapheme",
  }).segment(text)) {
    const chunk = normalizeText(part.segment, options.foldDiacritics);
    normalized += chunk;
    for (let i = 0; i < chunk.toLowerCase().length; i++) {
      starts.push(part.index);
      ends.push(part.index + part.segment.length);
    }
  }
  for (const match of normalized
    .toLowerCase()
    .matchAll(/[\p{L}\p{N}\p{M}]+/gu)) {
    const word = match[0];
    if (!terms.has(word) && !prefixes.some((prefix) => word.startsWith(prefix)))
      continue;
    const start = starts[match.index]!,
      end = ends[match.index + match[0].length - 1]!;
    const previous = ranges[ranges.length - 1];
    if (previous && start < previous.end)
      ranges[ranges.length - 1] = { start: previous.start, end };
    else ranges.push({ start, end });
  }
  return ranges;
}
