/** Text analysis options shared by the engine, highlighter and suggestions. */
export interface TokenizeOptions {
  /** Ignore Latin-style combining accents so "café" matches "cafe". Default false. */
  readonly foldDiacritics?: boolean;
}
const COMBINING_ACCENTS = /[̀-ͯ]/g;
/** Unicode-normalize without changing case; optionally strip combining accents. */
export function normalizeText(text: string, foldDiacritics = false): string {
  return foldDiacritics
    ? text.normalize("NFKD").replace(COMBINING_ACCENTS, "").normalize("NFC")
    : text.normalize("NFKC");
}
/** Normalize with Unicode NFKC and locale-independent lowercase; split letters/numbers. */
export function tokenize(
  text: string,
  { foldDiacritics = false }: TokenizeOptions = {},
): readonly string[] {
  return (
    normalizeText(text, foldDiacritics)
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
  );
}
