import type { ProductCardData } from "~/components/store/product-card";
import { PRODUCT_CARD_COLUMNS } from "~/components/store/product-card";
import { type Db, must } from "~/lib/supabase.server";
import { isAllCollection, mentions } from "./matching";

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

export type CollectionTileData = { handle: string; title: string; image_path: string | null; count: number };

/** Collections with a picture: their own, or else their first product's. */
export function toTiles(
  collections: Awaited<ReturnType<typeof publishedCollections>>,
  products: CatalogCard[],
): CollectionTileData[] {
  return collections.map((collection) => {
    const inside = isAllCollection(collection.handle)
      ? products
      : products.filter((product) => product.collection_handles.includes(collection.handle));
    return {
      ...collection,
      image_path: collection.image_path ?? inside.find((product) => product.image_path)?.image_path ?? null,
      count: inside.length,
    };
  });
}

/** Guides without their own picture borrow one from the collection they are about. */
export function withPlantPhotos<G extends { title: string; image_path: string | null }>(
  guides: G[],
  tiles: CollectionTileData[],
): G[] {
  return guides.map((guide) => ({
    ...guide,
    image_path: guide.image_path ?? tiles.find((tile) => mentions(guide.title, tile.title))?.image_path ?? null,
  }));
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
