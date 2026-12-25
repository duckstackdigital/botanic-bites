import { redirect } from "react-router";
import { z } from "zod";
import { cartCookieHeader, findOrCreateCart, readCartId } from "~/lib/cart.server";
import { cloudflareContext } from "~/lib/context.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import type { Route } from "./+types/cart-restore";

/**
 * Opens a saved cart from an abandoned-cart email, on any device. The plants and the discount code are copied into the
 * visitor's own cart: emails get forwarded, and the saved cart also leads to its owner's name, address and unpaid order.
 */
export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const id = z.uuid().safeParse(params.id);
  if (!id.success || id.data === (await readCartId(request, env))) return redirect("/cart");

  const db = createServiceClient(env);
  const { data: saved } = await db
    .from("carts")
    .select("discount_code, cart_items(variant_id, quantity)")
    .eq("id", id.data)
    .maybeSingle();
  if (!saved?.cart_items.length) return redirect("/cart");

  const cartId = await findOrCreateCart(db, request, env);
  const items = saved.cart_items.map((item) => ({ ...item, cart_id: cartId }));
  // Plants that are already in this cart keep their own quantity.
  must(await db.from("cart_items").upsert(items, { ignoreDuplicates: true }).select("variant_id"));
  if (saved.discount_code) {
    await db.from("carts").update({ discount_code: saved.discount_code }).eq("id", cartId).is("discount_code", null);
  }
  return redirect("/cart", { headers: { "Set-Cookie": await cartCookieHeader(env, cartId) } });
}
