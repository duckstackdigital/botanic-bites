import { z } from "zod";
import { cloudflareContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { payfastConfig, verifyNotification } from "~/lib/payments/payfast.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/payfast";

/**
 * Payfast's payment notification. This, not the shopper's return to the site,
 * is what marks an order as paid. Payfast retries until it gets a 200.
 */
export async function action({ request, context }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  const verified = await verifyNotification(payfastConfig(env), await request.text());
  if (!verified.ok) {
    console.warn("Payfast notification rejected:", verified.reason);
    return new Response("Rejected", { status: 400 });
  }
  const { notification } = verified;
  if (notification.status !== "COMPLETE") return new Response("OK");
  if (!z.uuid().safeParse(notification.orderId).success || !notification.paymentId) {
    console.error("Payfast payment without a known order", notification.paymentId);
    return new Response("OK");
  }

  const { data: outcome, error } = await createServiceClient(env).rpc("confirm_payment", {
    p_order_id: notification.orderId,
    p_provider: "payfast",
    p_provider_payment_id: notification.paymentId,
    p_amount_cents: notification.amountCents,
    p_fee_cents: notification.feeCents,
    p_raw: notification.raw,
  });
  // A 500 makes Payfast try again later.
  if (error) throw new Error(`confirm_payment failed: ${error.message}`);
  if (outcome !== "confirmed" && outcome !== "duplicate")
    console.error("Payfast payment needs attention:", outcome, notification.paymentId);
  ctx.waitUntil(flushOutbox(env));
  return new Response("OK");
}

export function loader() {
  return new Response("Method not allowed", { status: 405 });
}
