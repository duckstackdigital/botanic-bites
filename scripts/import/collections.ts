/** The product export has no collections, so they come from the live shop or from each product's Type. */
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

/** Collections already on the old shop, so a Type maps to the same web address. */
const KNOWN: Record<string, string> = {
  butterworts: "Butterworts",
  substrates: "Soil mixes",
  "sun-pitchers": "Sun Pitchers",
  "temperate-sundews": "Temperate Sundews",
  "tropical-pitcher-plants": "Tropical Pitcher Plants",
  "tropical-sundews": "Tropical Sundews",
  "trumpet-pitcher-plants": "Trumpet Pitcher Plants",
  "venus-flytraps": "Venus Flytraps",
};

// The new storefront already lists everything, so these need no collection.
const SKIPPED = new Set(["shop-all", "all", "frontpage"]);

const singular = (text: string) => slugify(text).replace(/s$/, "");

export function collectionsFromTypes(products: ParsedProduct[]): ImportedCollection[] {
  const found = new Map<string, ImportedCollection>();
  for (const product of products) {
    const wanted = singular(product.type);
    if (!wanted) continue;
    const known = Object.entries(KNOWN).find(
      ([handle, title]) => singular(handle) === wanted || singular(title) === wanted,
    );
    const handle = known?.[0] ?? slugify(product.type);
    let collection = found.get(handle);
    if (!collection) {
      collection = {
        handle,
        title: known?.[1] ?? product.type,
        descriptionHtml: "",
        position: found.size,
        products: [],
      };
      found.set(handle, collection);
    }
    collection.products.push(product.handle);
  }
  return [...found.values()];
}

type ShopifyCollections = { collections: { handle: string; title: string; description: string | null }[] };
type ShopifyProducts = { products: { handle: string }[] };

/** Reads collections and their members from the live shop. Refusals become warnings. */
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
    if (!members) continue;
    result.push({
      handle: item.handle,
      title: item.title,
      descriptionHtml: cleanHtml(item.description ?? ""),
      position,
      products: members.products.map((product) => slugify(product.handle)),
    });
  }
  return result;
}

/** Live membership wins; Type only places the products the live shop did not account for. */
export function mergeCollections(products: ParsedProduct[], live: ImportedCollection[]): ImportedCollection[] {
  const placed = new Set(live.flatMap((collection) => collection.products));
  const result = [...live];
  for (const fallback of collectionsFromTypes(products.filter((product) => !placed.has(product.handle)))) {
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
