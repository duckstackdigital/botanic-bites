import { useEffect, useState } from "react";
import { data, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { NextStep, type OrderPanel, QuietActions } from "~/components/admin/order-actions";
import { OrderDialog } from "~/components/admin/order-dialogs";
import { customerName } from "~/components/admin/order-format";
import { EmailsPanel, TimelinePanel } from "~/components/admin/order-history";
import { PackingSlip } from "~/components/admin/order-packing-slip";
import { CustomerPanel, DeliveryPanel, ItemsPanel, PaymentPanel } from "~/components/admin/order-panels";
import { PageHeader } from "~/components/admin/page-header";
import { OrderBadges, refundOwed } from "~/components/admin/status-badge";
import { MessageCircle, Printer, TriangleAlert } from "~/components/icons";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { type OrderResult, orderActionSchema, runOrderAction } from "~/lib/admin-orders.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { formatDate, formatDateTime, formatMoney } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/order";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData ? `Order ${loaderData.number} | Admin` : "Order | Admin" }];
}

const notFound = () => new Response("Order not found", { status: 404 });

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  if (!z.uuid().safeParse(params.id).success) throw notFound();
  const [order, settings, emails, next] = await Promise.all([
    db
      .from("orders")
      .select("*, order_items(*), payments(*), refunds(*), order_events(*)")
      .eq("id", params.id)
      .order("title", { referencedTable: "order_items" })
      .order("id", { referencedTable: "order_events", ascending: false })
      .maybeSingle(),
    db.from("store_settings").select("store_name, order_prefix, pickup_name, pickup_address").single(),
    db
      .from("email_outbox")
      .select("id, automation_key, status, sent_at, send_after, email_automations!inner(name, category)")
      .eq("order_id", params.id)
      .neq("email_automations.category", "staff")
      .order("created_at"),
    // The oldest other parcel waiting, so packing can carry straight on.
    db
      .from("orders")
      .select("id, number")
      .in("payment_status", ["paid", "partially_refunded"])
      .eq("fulfilment_status", "unfulfilled")
      .is("cancelled_at", null)
      .neq("id", params.id)
      .order("paid_at")
      .limit(1)
      .maybeSingle(),
  ]);
  if (order.error) throw new Error(order.error.message);
  if (!order.data) throw notFound();
  if (next.error) throw new Error(next.error.message);
  const store = must(settings);
  return {
    order: order.data,
    store,
    emails: must(emails),
    number: `${store.order_prefix}${order.data.number}`,
    next: next.data && { id: next.data.id, number: `${store.order_prefix}${next.data.number}` },
  };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user } = context.get(sessionContext);
  const { env, ctx } = context.get(cloudflareContext);
  const fail = (error: string) => data<OrderResult>({ error }, { status: 400 });

  const parsed = parseForm(orderActionSchema, await request.formData());
  if (!parsed.ok) return fail(Object.values(parsed.errors)[0] ?? "Check the form and try again.");

  const { result, email } = await runOrderAction(db, params.id, user?.id, parsed.data);
  if (result.error) return fail(result.error);
  if (email) ctx.waitUntil(flushOutbox(env));
  return data<OrderResult>(result);
}

export default function OrderPage({ loaderData }: Route.ComponentProps) {
  // A fresh view per order, so nothing from the last one follows along to the next.
  return <OrderView key={loaderData.order.id} {...loaderData} />;
}

function OrderView({ order, store, emails, number, next }: Route.ComponentProps["loaderData"]) {
  const fetcher = useFetcher<OrderResult>({ key: `order-${order.id}` });
  useActionToast(fetcher.data);
  const [panel, setPanel] = useState<OrderPanel>(null);
  useEffect(() => {
    if (fetcher.data && !fetcher.data.error) setPanel(null);
  }, [fetcher.data]);

  const name = customerName(order);
  const pickup = order.shipping_kind === "pickup";
  const address = (order.shipping_address ?? {}) as Partial<
    Record<"line1" | "line2" | "suburb" | "city" | "province" | "postal_code", string>
  >;
  const addressLines = pickup
    ? []
    : [address.line1, address.line2, address.suburb, address.city, address.province, address.postal_code].filter(
        (line): line is string => Boolean(line),
      );
  const toPack =
    !order.cancelled_at &&
    order.fulfilment_status === "unfulfilled" &&
    (order.payment_status === "paid" || order.payment_status === "partially_refunded");

  return (
    <>
      <div className="grid grid-cols-1 gap-4 print:hidden">
        <PageHeader
          title={`Order ${number}`}
          back={{ to: "/admin/orders", label: "Orders" }}
          description={
            <span className="flex flex-wrap items-center gap-2">
              {formatDateTime(order.created_at)}
              <OrderBadges order={order} />
            </span>
          }
          actions={
            !order.cancelled_at && (
              <Button variant="outline" onClick={() => window.print()}>
                <Printer aria-hidden />
                Print packing slip
              </Button>
            )
          }
        />

        {refundOwed(order) && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>{formatMoney(order.total_cents - order.refunded_cents)} still to refund</AlertTitle>
            <AlertDescription>
              <p>Refund it in your Payfast dashboard, then record it here.</p>
              <Button variant="outline" className="mt-2" onClick={() => setPanel("refund")}>
                Record refund
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {order.needs_attention && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>Needs attention</AlertTitle>
            <AlertDescription>
              <p>{order.needs_attention}</p>
              <fetcher.Form method="post" className="mt-2">
                <SubmitButton fetcher={fetcher} name="intent" value="resolve" variant="outline" size="sm">
                  Mark as resolved
                </SubmitButton>
              </fetcher.Form>
            </AlertDescription>
          </Alert>
        )}

        {/* On phones the columns dissolve so the cards follow the job: pick, address, hand over. */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="contents lg:grid lg:grid-cols-1 lg:gap-4">
            {order.customer_note && (
              <Alert className="order-1 lg:order-none">
                <MessageCircle aria-hidden />
                <AlertTitle>Note from customer</AlertTitle>
                <AlertDescription className="whitespace-pre-wrap">{order.customer_note}</AlertDescription>
              </Alert>
            )}
            <ItemsPanel
              title={toPack ? "Items to pack" : "Items"}
              items={order.order_items}
              className="order-2 lg:order-none"
            />
            <NextStep
              order={order}
              open={setPanel}
              sent={fetcher.data?.sent}
              next={next}
              className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 order-9 self-end max-md:-mt-1 md:static lg:order-none"
            />
            <QuietActions order={order} fetcher={fetcher} open={setPanel} className="order-5 lg:order-none" />
            <PaymentPanel order={order} className="order-6 lg:order-none" />
          </div>
          <div className="contents lg:grid lg:grid-cols-1 lg:gap-4">
            <DeliveryPanel
              order={order}
              name={name}
              addressLines={addressLines}
              pickupAt={{ name: store.pickup_name || store.store_name, address: store.pickup_address }}
              className="order-3 lg:order-none"
            />
            <CustomerPanel order={order} name={name} number={number} className="order-4 lg:order-none" />
            <EmailsPanel emails={emails} className="order-7 lg:order-none" />
            <TimelinePanel events={order.order_events} className="order-8 lg:order-none" />
          </div>
        </div>
      </div>

      <OrderDialog
        panel={panel}
        order={order}
        readyEmailed={emails.some((email) => email.automation_key === "order_ready_for_pickup")}
        fetcher={fetcher}
        onClose={() => setPanel(null)}
      />
      <PackingSlip
        storeName={store.store_name}
        orderNumber={number}
        date={formatDate(order.created_at)}
        name={name}
        phone={order.phone}
        addressLines={addressLines}
        shippingName={order.shipping_name}
        note={order.customer_note}
        items={order.order_items}
      />
    </>
  );
}
