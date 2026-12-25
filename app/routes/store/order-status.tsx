import { useEffect, useState } from "react";
import { Form, Link, useRevalidator, useRouteLoaderData } from "react-router";
import { z } from "zod";
import { ORDER_DETAIL_COLUMNS, OrderDetails } from "~/components/account/order-details";
import { SpotIcon } from "~/components/spot-icon";
import { OrderIcon } from "~/components/store/order-icon";
import { ThankYou } from "~/components/store/thank-you";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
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
  const paid = !pending && !order.cancelled_at && order.payment_status !== "refunded";
  const fresh = justPaid && paid;
  const travelling =
    paid && order.shipping_kind === "delivery" && ["shipped", "delivered"].includes(order.fulfilment_status);
  if (!layout) return null;
  const name = `Order ${layout.settings.order_prefix}${order.number}`;
  return (
    <div className="container-page max-w-5xl py-10 lg:py-14">
      {/* Stays in place while the payment is confirmed, so screen readers hear the answer arrive. */}
      <div role="status">
        {fresh ? (
          <ThankYou
            firstName={order.first_name}
            email={String(order.email)}
            pickup={order.shipping_kind === "pickup"}
            dispatchNote={layout.settings.dispatch_note}
            plants={order.order_items}
          />
        ) : (
          <div className="max-w-prose">
            {confirming ? (
              <SpotIcon name="clock" className="mb-4 animate-pulse" />
            ) : (
              <OrderIcon order={order} className="mb-4" />
            )}
            <p className="text-muted-foreground">{name}</p>
            <h1 className="mt-1 text-3xl font-medium">{confirming ? "Confirming your payment" : stage.title}</h1>
            <p className="mt-3">
              {confirming
                ? "This usually takes a few seconds. You can close this page. We'll email you as soon as your payment is confirmed."
                : pending && justPaid
                  ? "Payfast hasn't confirmed your payment yet. Some bank payments take a little longer. We'll email you as soon as it clears, so please don't pay twice."
                  : stage.body}
            </p>
            {paid && order.shipping_kind === "delivery" && order.fulfilment_status === "unfulfilled" && (
              <p className="text-muted-foreground mt-2">{layout.settings.dispatch_note}</p>
            )}
            {travelling && (
              <p className="mt-2">
                Open the box as soon as it arrives. If anything is damaged, email photos to{" "}
                <a href={`mailto:${layout.settings.support_email}`} className="text-brand underline underline-offset-4">
                  {layout.settings.support_email}
                </a>{" "}
                within 12 hours.
              </p>
            )}
          </div>
        )}
      </div>
      {pending && !justPaid && (
        <Button asChild size="lg" className="mt-6">
          <Link to={`/checkout/pay/${order.access_token}`}>Pay now</Link>
        </Button>
      )}
      {order.cancelled_at && order.payment_status === "pending" && (
        <Button asChild size="lg" className="mt-6">
          <Link to="/cart">Go to your cart</Link>
        </Button>
      )}
      {paid && (
        <section className="mt-8">
          <h2 className="text-lg font-medium">
            {order.fulfilment_status === "delivered" ? "Looking after them" : "While you wait"}
          </h2>
          <div className="mt-3 grid gap-3 sm:flex">
            <Button asChild variant="outline" size="lg">
              <Link to="/care-guides">Read the care guides</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/pages/contact">Ask us a question</Link>
            </Button>
          </div>
        </section>
      )}
      <div className="mt-10 border-t pt-8">
        {fresh && <h2 className="mb-5 text-lg font-medium">{name}</h2>}
        <OrderDetails order={order} settings={layout.settings} />
      </div>
      {!signedIn && !pending && (
        <section className="mt-12 border-t pt-8">
          <h2 className="text-lg font-medium">Keep all your orders in one place</h2>
          <p className="text-muted-foreground mt-1 mb-4 max-w-prose">
            Sign in with {order.email} and this order will be waiting there. No password needed.
          </p>
          <Form method="post" action="/login?next=%2Faccount">
            <input type="hidden" name="email" value={String(order.email)} />
            <SubmitButton variant="outline" name="intent" value="send-code">
              Email me a code
            </SubmitButton>
          </Form>
        </section>
      )}
    </div>
  );
}
