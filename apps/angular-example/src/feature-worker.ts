import { createSearchEngine } from "@anasmasti/core";
import { bm25 } from "@anasmasti/core/bm25";
import { attachWorkerRuntime } from "@anasmasti/workers/runtime";
import { webTransport } from "@anasmasti/workers/web";
import { products, isProduct, type Product } from "./features-data.js";
attachWorkerRuntime(
  webTransport(self),
  createSearchEngine<Product>(
    { id: "id", fields: { name: { boost: 3 }, text: {} }, ranking: bm25() },
    products,
  ),
  isProduct,
);
