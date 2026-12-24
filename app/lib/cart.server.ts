import { createCookie } from "react-router";
import type { Quote } from "./cart";
import { MAX_LINE_QUANTITY } from "./constants";
import { createServiceClient, type Db, must } from "./supabase.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cartCookie = (env: Env) =>
  createCookie("cart", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: env.SITE_URL.startsWith("https://"),
    maxAge: 60 * 60 * 24 * 60,
  });

/** The cart id is a random UUID in an httpOnly cookie, so holding it is what grants access. */
export async function readCartId(request: Request, env: Env): Promise<string | null> {
  const id: unknown = await cartCookie(env).parse(request.headers.get("Cookie"));
  return typeof id === "string" && UUID.test(id) ? id : null;
}

export function cartCookieHeader(env: Env, cartId: string): Promise<string> {
  return cartCookie(env).serialize(cartId);
}

/** Prices the cart with live stock and discounts. Null when there is no cart yet. */
export async function getQuote(
  db: Db,
  cartId: string,
  options: { shippingMethodId?: string; province?: string } = {},
): Promise<Quote | null> {
  const { data, error } = await db.rpc("quote_cart", {
    p_cart_id: cartId,
    p_shipping_method_id: options.shippingMethodId,
    p_province: options.province,
  });
  if (error) throw new Error(error.message);
  return data as unknown as Quote | null;
}

/** Number shown on the cart icon. */
export async function getCartCount(request: Request, env: Env): Promise<number> {
  const id = await readCartId(request, env);
  if (!id) return 0;
  const { data } = await createServiceClient(env).from("cart_items").select("quantity").eq("cart_id", id);
  return (data ?? []).reduce((sum, item) => sum + item.quantity, 0);
}

export async function findOrCreateCart(db: Db, request: Request, env: Env): Promise<string> {
  const id = await readCartId(request, env);
  if (id) {
    const { data } = await db.from("carts").select("id").eq("id", id).maybeSingle();
    if (data) return data.id;
  }
  return must(await db.from("carts").insert({}).select("id").single()).id;
}

/**
 * Sets a line to an exact quantity, capped at what can be bought. Zero removes
 * it. Returns the quantity that ended up in the cart.
 */
export async function setLineQuantity(db: Db, cartId: string, variantId: string, quantity: number): Promise<number> {
  const cart = await db.from("carts").select("pending_order_id").eq("id", cartId).maybeSingle();
  const quote = await db.rpc("quote_items", {
    p_items: [{ variant_id: variantId, quantity: 1 }],
    p_held_order_id: cart.data?.pending_order_id ?? undefined,
  });
  const line = (must(quote) as unknown as Quote).lines[0];
  const available = line?.purchasable ? line.available : 0;
  const wanted = Math.max(0, Math.min(Math.trunc(quantity) || 0, available, MAX_LINE_QUANTITY));
  const result =
    wanted === 0
      ? await db.from("cart_items").delete().eq("cart_id", cartId).eq("variant_id", variantId)
      : await db.from("cart_items").upsert({ cart_id: cartId, variant_id: variantId, quantity: wanted });
  if (result.error) throw new Error(result.error.message);
  await db.from("carts").update({ updated_at: new Date().toISOString(), recovery_queued_at: null }).eq("id", cartId);
  return wanted;
}

export async function addToCart(
  db: Db,
  cartId: string,
  variantId: string,
  quantity: number,
): Promise<{ added: number; inCart: number }> {
  const { data } = await db
    .from("cart_items")
    .select("quantity")
    .eq("cart_id", cartId)
    .eq("variant_id", variantId)
    .maybeSingle();
  const before = data?.quantity ?? 0;
  const inCart = await setLineQuantity(db, cartId, variantId, before + quantity);
  return { added: Math.max(0, inCart - before), inCart };
}
