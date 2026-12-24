import { redirect } from "react-router";
import { z } from "zod";
import { cartCookieHeader } from "~/lib/cart.server";
import { cloudflareContext } from "~/lib/context.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/cart-restore";

/** Opens a saved cart from an abandoned-cart email, on any device. */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const id = z.uuid().safeParse(params.id);
  if (!id.success) return redirect("/cart");
  const { data } = await createServiceClient(env).from("carts").select("id").eq("id", id.data).maybeSingle();
  return redirect("/cart", data ? { headers: { "Set-Cookie": await cartCookieHeader(env, data.id) } } : undefined);
}
