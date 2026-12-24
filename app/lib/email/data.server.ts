import { formatMoney } from "../format";
import { type Db, must } from "../supabase.server";
import type { EmailStore, ProductTile } from "./model";

export async function loadStore(db: Db): Promise<EmailStore> {
  const row = must(
    await db
      .from("store_settings")
      .select("store_name, support_email, pickup_name, pickup_address, pickup_hours, dispatch_note, order_prefix")
      .single(),
  );
  return {
    storeName: row.store_name,
    supportEmail: row.support_email,
    pickupName: row.pickup_name,
    pickupAddress: row.pickup_address,
    pickupHours: row.pickup_hours,
    dispatchNote: row.dispatch_note,
    orderPrefix: row.order_prefix,
  };
}

/** Inboxes need absolute addresses, and most cannot use srcset, so one sensible size is picked. */
export function emailImageUrl(env: Env, path: string, width: number): string {
  if (path.startsWith("/")) return `${env.SITE_URL}${path}`;
  const source = /^https?:\/\//.test(path)
    ? path
    : `${env.SUPABASE_URL}/storage/v1/object/public/media/${encodeURI(path)}`;
  if (env.IMAGE_TRANSFORMS === "on") {
    return `${env.SITE_URL}/cdn-cgi/image/width=${width},quality=80,format=jpeg,fit=scale-down/${source}`;
  }
  if (source.includes("cdn.shopify.com")) return `${source}${source.includes("?") ? "&" : "?"}width=${width}`;
  return source;
}

/** Price and photo for product blocks, as they are right now. Unpublished products are left out. */
export async function loadProductTiles(env: Env, db: Db, ids: string[]): Promise<Map<string, ProductTile>> {
  if (ids.length === 0) return new Map();
  const products = must(
    await db
      .from("products")
      .select(
        "id, handle, title, product_variants(price_cents, compare_at_price_cents), product_images(path, position)",
      )
      .in("id", ids)
      .eq("status", "active")
      .lte("published_at", new Date().toISOString()),
  );
  return new Map(
    products.map((product) => {
      const [cheapest, ...others] = [...product.product_variants].sort((a, b) => a.price_cents - b.price_cents);
      const price = cheapest ? formatMoney(cheapest.price_cents) : "";
      const varies = others.some((variant) => variant.price_cents !== cheapest.price_cents);
      const was = cheapest?.compare_at_price_cents ?? 0;
      const photo = [...product.product_images].sort((a, b) => a.position - b.position)[0];
      const tile: ProductTile = {
        title: product.title,
        url: `${env.SITE_URL}/products/${product.handle}`,
        imageUrl: photo ? emailImageUrl(env, photo.path, 600) : null,
        price: varies ? `From ${price}` : price,
        wasPrice: cheapest && was > cheapest.price_cents ? formatMoney(was) : undefined,
      };
      return [product.id, tile];
    }),
  );
}
