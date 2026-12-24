import { useEffect, useState } from "react";
import { Link, useRevalidator, useRouteLoaderData } from "react-router";
import { z } from "zod";
import { ORDER_DETAIL_COLUMNS, OrderDetails } from "~/components/account/order-details";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { orderStage } from "~/lib/orders";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/order-status";
import type { StoreLayoutData } from "./layout";

export const meta: Route.MetaFunction = () => [
  { title: "Your order | Botanic Bites" },
  { name: "robots", content: "noindex" },
  // The address of this page is what grants access, so do not leak it to other sites.
  { name: "referrer", content: "no-referrer" },
];

export async function loader({ params, url, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const token = z.uuid().safeParse(params.token);
  if (!token.success) throw new Response("Not found", { status: 404 });
  const { data: order } = await createServiceClient(env)
    .from("orders")
    .select(ORDER_DETAIL_COLUMNS)
    .eq("access_token", token.data)
    .maybeSingle();
  if (!order) throw new Response("Not found", { status: 404 });
  return { order, justPaid: url.searchParams.has("paid"), signedIn: Boolean(context.get(sessionContext).user) };
}

const POLL_MS = 3000;
const POLL_LIMIT = 30;

export default function OrderStatus({ loaderData }: Route.ComponentProps) {
  const { order, justPaid, signedIn } = loaderData;
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  const { revalidate } = useRevalidator();
  const [polls, setPolls] = useState(0);
  const pending = order.payment_status === "pending" && !order.cancelled_at;
  const confirming = pending && justPaid && polls < POLL_LIMIT;

  // Payfast tells the server about the payment separately, usually within seconds.
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => {
      setPolls(polls + 1);
      void revalidate();
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [confirming, polls, revalidate]);

  const stage = orderStage(order);
  const fresh = justPaid && !pending && !order.cancelled_at;
  if (!layout) return null;
  return (
    <div className="container-page max-w-5xl py-10 lg:py-14">
      <div role="status" className="max-w-prose">
        <p className="text-muted-foreground">
          Order {layout.settings.order_prefix}
          {order.number}
        </p>
        <h1 className="mt-1 flex items-center gap-3 text-3xl font-medium">
          {confirming && <Spinner className="size-6" />}
          {confirming ? "Confirming your payment" : fresh ? `Thank you, ${order.first_name}` : stage.title}
        </h1>
        <p className="mt-3">
          {confirming
            ? "This usually takes a few seconds. You can close this page, we'll email you either way."
            : fresh
              ? `Your payment is through and we've emailed a confirmation to ${order.email}. ${stage.body}`
              : pending && justPaid
                ? "Payfast hasn't confirmed your payment yet. Some bank payments take a little longer. We'll email you as soon as it clears, so please don't pay twice."
                : stage.body}
        </p>
        {!pending &&
          order.shipping_kind === "delivery" &&
          order.fulfilment_status === "unfulfilled" &&
          !order.cancelled_at && <p className="text-muted-foreground mt-2">{layout.settings.dispatch_note}</p>}
      </div>
      {pending && !justPaid && (
        <Button asChild size="lg" className="mt-6">
          <Link to={`/checkout/pay/${order.access_token}`}>Pay now</Link>
        </Button>
      )}
      <div className="mt-10 border-t pt-8">
        <OrderDetails order={order} settings={layout.settings} />
      </div>
      {!signedIn && !pending && (
        <section className="mt-12 border-t pt-8">
          <h2 className="text-lg font-medium">Keep all your orders in one place</h2>
          <p className="text-muted-foreground mt-1 mb-4 max-w-prose">
            Sign in with {order.email} and this order will be waiting there. No password needed, we'll email you a code.
          </p>
          <Button asChild variant="outline">
            <Link to="/login?next=/account">Sign in</Link>
          </Button>
        </section>
      )}
    </div>
  );
}
