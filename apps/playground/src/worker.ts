import { createSearchEngine } from "@anasmasti/core";
import { bm25 } from "@anasmasti/core/bm25";
import { attachWorkerRuntime } from "@anasmasti/workers/runtime";
import { webTransport } from "@anasmasti/workers/web";
import { isProduct } from "./model.js";
import type { Product } from "./model.js";
const options = new URL(self.location.href).searchParams;
const engine = createSearchEngine<Product>({
  id: "id",
  fields: { name: { boost: Number(options.get("boost")) }, description: {} },
  ...(options.get("prefix") === "off"
    ? {}
    : {
        prefix:
          options.get("prefix") === "all"
            ? ("all" as const)
            : ("last" as const),
      }),
  foldDiacritics: options.get("fold") !== "false",
  ...(options.get("ranking") === "bm25"
    ? {
        ranking: bm25({
          k1: Number(options.get("k1")),
          b: Number(options.get("b")),
        }),
      }
    : {}),
});
attachWorkerRuntime(webTransport(self), engine, isProduct);
