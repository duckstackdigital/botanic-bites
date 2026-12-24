import { useEffect, useRef } from "react";
import { Link, redirect } from "react-router";
import { z } from "zod";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cloudflareContext } from "~/lib/context.server";
import { formatMoney } from "~/lib/format";
import { buildPaymentForm, payfastConfig } from "~/lib/payments/payfast.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import type { Route } from "./+types/pay";

export async function loader({ params, url, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const token = z.uuid().safeParse(params.token);
  if (!token.success) throw new Response("Not found", { status: 404 });
  const db = createServiceClient(env);
  const [{ data: order }, settings] = await Promise.all([
    db
      .from("orders")
      .select("id, number, payment_status, cancelled_at, total_cents, email, first_name, last_name, reserved_until")
      .eq("access_token", token.data)
      .maybeSingle(),
    db.from("store_settings").select("store_name, order_prefix").single(),
  ]);
  if (!order) throw new Response("Not found", { status: 404 });
  if (order.payment_status !== "pending") throw redirect(`/orders/${token.data}`);

  const store = must(settings);
  const name = `${store.order_prefix}${order.number}`;
  const holdUntil = order.reserved_until ? formatTime(order.reserved_until) : null;
  const expired = order.cancelled_at !== null;
  return {
    name,
    totalCents: order.total_cents,
    expired,
    cancelled: url.searchParams.has("cancelled"),
    holdUntil,
    payment: expired
      ? null
      : buildPaymentForm(payfastConfig(env), {
          orderId: order.id,
          orderName: `${store.store_name} order ${name}`,
          totalCents: order.total_cents,
          email: order.email as string,
          firstName: order.first_name,
          lastName: order.last_name,
          returnUrl: `${env.SITE_URL}/orders/${token.data}?paid=1`,
          cancelUrl: `${env.SITE_URL}/checkout/pay/${token.data}?cancelled=1`,
          notifyUrl: `${env.SITE_URL}/webhooks/payfast`,
        }),
  };
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone: "Africa/Johannesburg",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function Pay({ loaderData }: Route.ComponentProps) {
  const { payment, name, totalCents, cancelled, expired, holdUntil } = loaderData;
  const formRef = useRef<HTMLFormElement>(null);
  const autoSubmit = payment !== null && !cancelled;

  useEffect(() => {
    if (autoSubmit) formRef.current?.submit();
  }, [autoSubmit]);

  if (expired || !payment) {
    return (
      <Message
        title="This order has expired"
        body="We held your plants for as long as we could, then released them. Your cart is still saved, so you can check out again."
      >
        <Button asChild size="lg">
          <Link to="/cart">Go to your cart</Link>
        </Button>
      </Message>
    );
  }
  return (
    <Message
      title={cancelled ? "Your payment wasn't completed" : "Taking you to Payfast"}
      body={
        cancelled
          ? `Nothing has been charged. We're holding your plants${holdUntil ? ` until ${holdUntil}` : ""}, so you can try again or pick another way to pay.`
          : `Order ${name}, ${formatMoney(totalCents)}. If nothing happens in a few seconds, tap the button.`
      }
      busy={autoSubmit}
    >
      <form ref={formRef} method="post" action={payment.action}>
        {payment.fields.map(([field, value]) => (
          <input key={field} type="hidden" name={field} value={value} />
        ))}
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          {cancelled ? `Try again, pay ${formatMoney(totalCents)}` : "Continue to Payfast"}
        </Button>
      </form>
      {cancelled && (
        <Button asChild size="lg" variant="outline">
          <Link to="/cart">Back to your cart</Link>
        </Button>
      )}
    </Message>
  );
}

function Message({
  title,
  body,
  busy,
  children,
}: {
  title: string;
  body: string;
  busy?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="container-page grid max-w-xl content-center gap-4 py-16">
      <h1 className="flex items-center gap-3 text-2xl font-medium">
        {busy && <Spinner className="size-6" />}
        {title}
      </h1>
      <p className="text-muted-foreground">{body}</p>
      <div className="mt-2 grid gap-3 sm:flex">{children}</div>
    </div>
  );
}
