# Search as you type

A search box is queried while the user is still typing, so `des` has to find "desk" and "design", `cafe` has to find "Café", and a typo such as `lmap` should still reach "lamp". Searchivo does all three with opt-in settings that keep exact whole-word matching as the default. [Playground](https://searchivo.netlify.app/playground/) · [Core reference](reference-core.md) · [Angular guide](angular.md).

## Turn it on

Set both options on the engine. They apply to every query, to `engine.tokenize()`, to autocomplete and to explanations, so the whole stack agrees.

```ts
import { createSearchEngine } from "@anasmasti/core";
import { createFuzzySearch } from "@anasmasti/core/fuzzy";
import { highlight } from "@anasmasti/core/highlight";

interface Product {
  id: number;
  name: string;
}
const engine = createSearchEngine<Product>(
  {
    id: "id",
    fields: { name: {} },
    prefix: "last", // the word being typed also matches longer words
    foldDiacritics: true, // "cafe" equals "café"
  },
  [
    { id: 1, name: "Desk lamp" },
    { id: 2, name: "Design book" },
    { id: 3, name: "Café table" },
  ],
);
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

check(engine.search("des").length === 2, "prefix finds desk and design");
check(
  engine.search("des ").length === 0,
  "a space ends the word, so expansion stops",
);
check(engine.search("cafe")[0]?.id === 3, "accents are ignored");

const fuzzy = createFuzzySearch(engine);
check(fuzzy("lmap").results[0]?.id === 1, "a transposed typo still finds lamp");

const options = { prefix: "last", foldDiacritics: true } as const;
check(
  highlight("Desk lamp", "des", options).length === 1,
  "highlights agree with hits",
);
console.log(engine.search("des").map((hit) => hit.document.name));
```

## How each part behaves

| Setting                                        | What it does                                                                                                             | Default |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------- |
| `prefix: "last"`                               | Only the final word expands, and only while the query does not end in a space.                                           | off     |
| `prefix: "all"`                                | Every word expands. Better for short fields such as names than for long text.                                            | off     |
| `prefix: { minLength, maxExpansions, weight }` | Shortest prefix (2), most frequent matching words kept (32) and score multiplier relative to an exact word (0.5).        | —       |
| `foldDiacritics: true`                         | Strips Latin-style combining accents in documents and queries. Marks that carry meaning in Arabic or Indic scripts stay. | off     |
| fuzzy `minLength` / `correctionWeight`         | Words shorter than 3 characters match exactly; corrections score 0.5 of an exact hit.                                    | 3 / 0.5 |

Exact words always outrank prefix hits and typo corrections, which both score half by default, so results do not jump around as the word completes.

## Keep highlights and suggestions consistent

Pass the same two options to `highlight`, otherwise the page marks different words than the engine matched. Use `engine.tokenize(text)` instead of the standalone `tokenize` whenever you need to know how the engine reads a query: it already applies accent folding.

## Debounce the input in Angular

The native input directive searches on every keystroke by default. For remote, worker or very large local sources, add a delay. The directive never overwrites text the user has typed but not yet searched, and it cancels the timer when the view is destroyed.

```html
<input searchivo [searchivoDebounce]="150" type="search" aria-label="Search" />
```

## Choose settings for your data

- **Product names and titles:** `prefix: "last"` and `foldDiacritics: true`.
- **Long articles:** keep `prefix: "last"`, raise `minLength` to 3 so very short prefixes do not match half the dictionary.
- **Identifiers and codes:** leave prefix off, or search that field with a separate engine, because partial matches on codes are rarely wanted.
- **Non-Latin text:** prefix matching works on any script. Word segmentation for Chinese and Japanese is not provided; index pre-segmented text.

Try each setting live in the [playground](https://searchivo.netlify.app/playground/) before committing to it, then read the [core reference](reference-core.md) for the exact option limits.
