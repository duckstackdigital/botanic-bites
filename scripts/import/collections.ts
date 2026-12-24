/** The product export has no collections, so they come from the live shop, or from each product's Type or name. */
import { slugify } from "~/lib/format";
import { cleanHtml } from "~/lib/sanitize";
import { must, type ScriptDb } from "../lib/env";
import { politeFetch } from "../lib/web";
import type { ParsedProduct } from "./shopify-products";

export type ImportedCollection = {
  handle: string;
  title: string;
  descriptionHtml: string;
  position: number;
  products: string[];
};

type Known = { handle: string; title: string; words: RegExp; initial?: string };

/** The old shop's collections, in the order the new shop lists them, and how their plants are named. */
const KNOWN: Known[] = [
  { handle: "venus-flytraps", title: "Venus Flytraps", words: /venus fly ?trap|dionaea/i },
  {
    handle: "trumpet-pitcher-plants",
    title: "Trumpet Pitcher Plants",
    words: /trumpet pitcher|sarracenia/i,
    initial: "S.",
  },
  {
    handle: "tropical-pitcher-plants",
    title: "Tropical Pitcher Plants",
    words: /tropical pitcher|nepenthes/i,
    initial: "N.",
  },
  { handle: "tropical-sundews", title: "Tropical Sundews", words: /tropical sundew/i },
  { handle: "temperate-sundews", title: "Temperate Sundews", words: /temperate sundew/i },
  { handle: "butterworts", title: "Butterworts", words: /butterwort|pinguicula/i, initial: "P." },
  { handle: "sun-pitchers", title: "Sun Pitchers", words: /sun pitcher|heliamphora/i, initial: "H." },
  { handle: "substrates", title: "Soil mixes", words: /plant mix|soil|substrate/i },
];

// The new storefront already lists everything, so these need no collection.
const SKIPPED = new Set(["shop-all", "all", "frontpage"]);

const singular = (text: string) => slugify(text).replace(/s$/, "");

const positionOf = (handle: string, otherwise: number) => {
  const index = KNOWN.findIndex((known) => known.handle === handle);
  return index === -1 ? KNOWN.length + otherwise : index;
};

/** Works out a product's collection from its Type, or from its name when it has none. */
function collectionOf(product: ParsedProduct): { handle: string; title: string } | undefined {
  const type = singular(product.type);
  if (!type) {
    return KNOWN.find(
      ({ words, initial }) => words.test(product.title) || (initial && product.title.startsWith(initial)),
    );
  }
  const known = KNOWN.find(({ handle, title }) => singular(handle) === type || singular(title) === type);
  return known ?? { handle: slugify(product.type), title: product.type };
}

export function collectionsFromProducts(products: ParsedProduct[]): ImportedCollection[] {
  const found = new Map<string, ImportedCollection>();
  for (const product of products) {
    const match = collectionOf(product);
    if (!match) continue;
    const { handle, title } = match;
    const collection = found.get(handle) ?? {
      handle,
      title,
      descriptionHtml: "",
      position: positionOf(handle, found.size),
      products: [],
    };
    collection.products.push(product.handle);
    found.set(handle, collection);
  }
  return [...found.values()];
}

type ShopifyCollections = { collections: { handle: string; title: string; description: string | null }[] };
type ShopifyProducts = { products: { handle: string }[] };

/** Reads collections and their members from the live shop. Refusals become warnings, and leave a collection empty. */
export async function collectionsFromShop(origin: string, warnings: string[]): Promise<ImportedCollection[]> {
  const read = async <T>(path: string): Promise<T | null> => {
    try {
      return (await (await politeFetch(new URL(path, origin).href)).json()) as T;
    } catch (error) {
      warnings.push(`Could not read ${path} (${(error as Error).message})`);
      return null;
    }
  };

  const list = await read<ShopifyCollections>("/collections.json?limit=250");
  const result: ImportedCollection[] = [];
  for (const [position, item] of (list?.collections ?? []).entries()) {
    if (SKIPPED.has(item.handle)) continue;
    const members = await read<ShopifyProducts>(`/collections/${item.handle}/products.json?limit=250`);
    result.push({
      handle: item.handle,
      title: item.title,
      descriptionHtml: cleanHtml(item.description ?? ""),
      position: positionOf(item.handle, position),
      products: (members?.products ?? []).map((product) => slugify(product.handle)),
    });
  }
  return result;
}

/** Live membership wins. Type or name places the products the live shop did not account for. */
export function mergeCollections(products: ParsedProduct[], live: ImportedCollection[]): ImportedCollection[] {
  const placed = new Set(live.flatMap((collection) => collection.products));
  const result = [...live];
  for (const fallback of collectionsFromProducts(products.filter((product) => !placed.has(product.handle)))) {
    const match = result.find((collection) => collection.handle === fallback.handle);
    if (match) match.products.push(...fallback.products);
    else result.push(fallback);
  }
  return result;
}

/** Creates missing collections and adds members without disturbing edits made in the admin. */
export async function saveCollections(
  db: ScriptDb,
  collections: ImportedCollection[],
  productIds: Map<string, string>,
): Promise<number> {
  let saved = 0;
  for (const collection of collections) {
    const members = collection.products.flatMap((handle) => productIds.get(handle) ?? []);
    if (members.length === 0) continue;
    must(
      await db
        .from("collections")
        .upsert(
          {
            handle: collection.handle,
            title: collection.title,
            description_html: collection.descriptionHtml,
            position: collection.position,
          },
          { onConflict: "handle", ignoreDuplicates: true },
        )
        .select("id"),
    );
    const { id } = must(await db.from("collections").select("id").eq("handle", collection.handle).single());
    must(
      await db
        .from("collection_products")
        .upsert(
          members.map((productId, position) => ({ collection_id: id, product_id: productId, position })),
          { onConflict: "collection_id,product_id", ignoreDuplicates: true },
        )
        .select("product_id"),
    );
    saved++;
  }
  return saved;
}
