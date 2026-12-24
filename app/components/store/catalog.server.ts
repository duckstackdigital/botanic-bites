import type { ProductCardData } from "~/components/store/product-card";
import { PRODUCT_CARD_COLUMNS } from "~/components/store/product-card";
import { type Db, must } from "~/lib/supabase.server";
import { isAllCollection, mentions } from "./matching";
import { type PlantArtName, plantKind } from "./plant-kinds";

/** A product card plus what the storefront needs to group and order it. */
export type CatalogCard = ProductCardData & {
  id: string;
  is_featured: boolean;
  product_type: string;
  collection_handles: string[];
};

export const CATALOG_COLUMNS = `${PRODUCT_CARD_COLUMNS}, is_featured, product_type, collection_handles`;

/** Every live product, in-stock and featured first. The catalogue is small enough to group in memory. */
export async function allCards(db: Db): Promise<CatalogCard[]> {
  const rows = must(
    await db
      .from("storefront_products")
      .select(CATALOG_COLUMNS)
      .order("in_stock", { ascending: false })
      .order("is_featured", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(1000),
  );
  return rows as unknown as CatalogCard[];
}

export async function publishedCollections(db: Db) {
  return must(
    await db
      .from("collections")
      .select("handle, title, image_path")
      .eq("is_published", true)
      .order("position")
      .order("title"),
  );
}

export type CollectionTileData = {
  handle: string;
  title: string;
  image_path: string | null;
  /** The drawing to show, unless the collection has its own picture. */
  art: PlantArtName | null;
  line: string | null;
  /** Products in the collection, and how many of them can be bought now. */
  count: number;
  available: number;
  /** Lowest price among the ones that can be bought now. */
  from_cents: number | null;
};

/** Collections with a picture: their own, a drawing of the plant, or else their first product's. */
export function toTiles(
  collections: Awaited<ReturnType<typeof publishedCollections>>,
  products: CatalogCard[],
): CollectionTileData[] {
  return collections.map((collection) => {
    const inside = isAllCollection(collection.handle)
      ? products
      : products.filter((product) => product.collection_handles.includes(collection.handle));
    const inStock = inside.filter((product) => product.in_stock);
    const kind = plantKind(collection.title) ?? plantKind(collection.handle);
    return {
      ...collection,
      image_path: collection.image_path ?? inside.find((product) => product.image_path)?.image_path ?? null,
      art: collection.image_path ? null : (kind?.art ?? null),
      line: kind?.line ?? null,
      count: inside.length,
      available: inStock.length,
      from_cents: inStock.length ? Math.min(...inStock.map((product) => product.price_min_cents)) : null,
    };
  });
}

/** Guides without their own picture get the drawing of their plant, or a photo from the collection they are about. */
export function withPlantPhotos<G extends { title: string; image_path: string | null }>(
  guides: G[],
  tiles: CollectionTileData[],
): (G & { art: PlantArtName | null })[] {
  return guides.map((guide) => ({
    ...guide,
    art: guide.image_path ? null : (plantKind(guide.title)?.art ?? null),
    image_path: guide.image_path ?? tiles.find((tile) => mentions(guide.title, tile.title))?.image_path ?? null,
  }));
}

/** Puts guides in the order the shop shows its collections, so the best-known plants come first. */
export function inCollectionOrder<G extends { art: PlantArtName | null }>(
  guides: G[],
  tiles: CollectionTileData[],
): G[] {
  const place = (guide: G) => {
    const index = tiles.findIndex((tile) => guide.art !== null && plantKind(tile.title)?.art === guide.art);
    return index === -1 ? tiles.length : index;
  };
  return [...guides].sort((a, b) => place(a) - place(b));
}

/**
 * Plants for the front of the shop: the ones marked as featured, then one from each collection in turn,
 * so a big batch of one plant (or three bags of soil) never fills the page.
 */
export function showcase(products: CatalogCard[], collections: { handle: string }[]): CatalogCard[] {
  const plants = products.filter(
    (product) =>
      product.in_stock &&
      ![product.title, ...product.collection_handles].some((text) => plantKind(text)?.supply === true),
  );
  const picked = plants.filter((product) => product.is_featured);
  const rest = plants.filter((product) => !product.is_featured);
  const order = collections.map(({ handle }) => handle).filter((handle) => !isAllCollection(handle));
  const homeOf = (product: CatalogCard) => order.find((handle) => product.collection_handles.includes(handle));
  const queues = [...order, undefined].map((handle) => rest.filter((product) => homeOf(product) === handle));
  for (let turn = 0; queues.some((queue) => queue.length > turn); turn++) {
    for (const queue of queues) if (queue[turn]) picked.push(queue[turn]);
  }
  return picked;
}

export async function publishedGuides(db: Db, limit = 100) {
  return must(
    await db
      .from("pages")
      .select("handle, title, excerpt, image_path")
      .eq("kind", "guide")
      .eq("is_published", true)
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(limit),
  );
}
