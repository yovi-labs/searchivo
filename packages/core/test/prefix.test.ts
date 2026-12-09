import { expect, test } from "vitest";
import { createSearchEngine, tokenize } from "../src/index.js";
import { createAutocomplete } from "../src/suggestions.js";
import { explainSearch } from "../src/explain.js";

interface Doc {
  id: number;
  name: string;
}
const docs: Doc[] = [
  { id: 1, name: "desk lamp" },
  { id: 2, name: "design book" },
  { id: 3, name: "Café table" },
  { id: 4, name: "desk" },
];
const config = { id: "id", fields: { name: {} } } as const;

test("prefix is off by default and opt-in per engine or per query", () => {
  const engine = createSearchEngine<Doc>(config, docs);
  expect(engine.search("des")).toEqual([]);
  expect(
    engine.search("des", undefined, { prefix: "last" }).map((h) => h.id),
  ).toEqual([1, 2, 4]);
  const typing = createSearchEngine<Doc>({ ...config, prefix: "last" }, docs);
  expect(typing.search("des").map((h) => h.id)).toEqual([1, 2, 4]);
  expect(typing.search("des", undefined, { prefix: false })).toEqual([]);
});
test("last mode stops expanding once the user types a space; exact hits outrank prefix hits", () => {
  const engine = createSearchEngine<Doc>({ ...config, prefix: "last" }, docs);
  expect(engine.search("des ")).toEqual([]);
  expect(engine.search("desk")[0]!.score).toBe(1);
  const hits = engine.search("des");
  expect(hits.every((hit) => hit.score <= 0.5)).toBe(true);
  expect(engine.search("lamp des").map((h) => h.id)).toEqual([1, 2, 4]);
});
test("all mode expands every token; minLength and maxExpansions bound the work", () => {
  const engine = createSearchEngine<Doc>(config, docs);
  expect(
    engine.search("de la", undefined, { prefix: "all" }).map((h) => h.id),
  ).toEqual([1, 2, 4]);
  expect(engine.search("d", undefined, { prefix: "last" })).toEqual([]);
  expect(
    engine
      .search("de", undefined, { prefix: { maxExpansions: 1 } })
      .map((h) => h.id),
  ).toEqual([1, 4]);
  expect(
    engine.search("de", undefined, { prefix: { weight: 1 } })[0]!.score,
  ).toBe(1);
});
test("prefix options are validated", () => {
  const engine = createSearchEngine<Doc>(config, docs);
  for (const prefix of [
    { mode: "x" },
    { minLength: 0 },
    { maxExpansions: 0 },
    { maxExpansions: 2000 },
    { weight: 0 },
    { weight: 2 },
  ])
    expect(() => engine.search("de", undefined, { prefix } as never)).toThrow(
      "prefix",
    );
  expect(() =>
    engine.search("de", undefined, { expansions: new Map([["x", -1]]) }),
  ).toThrow("expansion");
});
test("prefix index follows mutations", () => {
  const engine = createSearchEngine<Doc>({ ...config, prefix: "last" }, docs);
  expect(engine.search("des")).toHaveLength(3);
  engine.remove(2);
  engine.upsert([{ id: 5, name: "desktop" }]);
  expect(
    engine
      .search("des")
      .map((h) => h.id)
      .sort(),
  ).toEqual([1, 4, 5]);
  engine.clear();
  expect(engine.search("des")).toEqual([]);
});
test("foldDiacritics matches accented and plain text both ways", () => {
  const engine = createSearchEngine<Doc>(
    { ...config, foldDiacritics: true },
    docs,
  );
  expect(engine.search("cafe").map((h) => h.id)).toEqual([3]);
  expect(engine.search("CAFÉ").map((h) => h.id)).toEqual([3]);
  expect(engine.search("café").map((h) => h.id)).toEqual([3]);
  expect(engine.tokenize("Crème Brûlée")).toEqual(["creme", "brulee"]);
  expect(tokenize("Crème", { foldDiacritics: true })).toEqual(["creme"]);
  expect(tokenize("Crème")).toEqual(["crème"]);
  expect(tokenize("مرحبا", { foldDiacritics: true })).toEqual(["مرحبا"]);
  expect(createAutocomplete(engine)("CAF")).toEqual(["cafe"]);
});
test("explain reports prefix contributions with their discounted scores", () => {
  const engine = createSearchEngine<Doc>(config, docs);
  const explanation = explainSearch(engine, "des", {
    search: { prefix: "last" },
  });
  expect(
    explanation.contributions.map((c) => [c.term, c.score]),
  ).toContainEqual(["desk", 0.5]);
});
test("version advances on every mutation; vocabularyVersion only on dictionary changes", () => {
  const engine = createSearchEngine<Doc>(config, docs);
  const [version, vocabulary] = [engine.version(), engine.vocabularyVersion()];
  engine.upsert([{ id: 1, name: "desk lamp" }]);
  expect(engine.version()).toBeGreaterThan(version);
  expect(engine.vocabularyVersion()).toBe(vocabulary);
  engine.remove(1);
  expect(engine.vocabularyVersion()).toBe(vocabulary + 1);
});
