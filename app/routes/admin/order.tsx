import { Copy, Mail, MessageCircle, Phone, Printer, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { data, Link, useFetcher } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { OrderActions } from "~/components/admin/order-actions";
import { customerName } from "~/components/admin/order-format";
import { PackingSlip } from "~/components/admin/order-packing-slip";
import { type ActionResult, useResultToast } from "~/components/admin/order-toast";
import { PageHeader } from "~/components/admin/page-header";
import { orderFulfilmentBadge, orderPaymentBadge, StatusBadge } from "~/components/admin/status-badge";
import { FormField } from "~/components/form-field";
import { StoredImage } from "~/components/stored-image";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { formatDate, formatDateTime, formatMoney, parseMoney } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/order";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData ? `Order ${loaderData.number} | Admin` : "Order | Admin" }];
}

const notFound = () => new Response("Order not found", { status: 404 });

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  if (!z.uuid().safeParse(params.id).success) throw notFound();
  const [order, settings] = await Promise.all([
    db
      .from("orders")
      .select("*, order_items(*), payments(*), refunds(*), order_events(*)")
      .eq("id", params.id)
      .order("title", { referencedTable: "order_items" })
      .order("id", { referencedTable: "order_events", ascending: false })
      .maybeSingle(),
    db.from("store_settings").select("store_name, order_prefix, pickup_name, pickup_address").single(),
  ]);
  if (order.error) throw new Error(order.error.message);
  if (!order.data) throw notFound();
  const store = must(settings);
  return { order: order.data, store, number: `${store.order_prefix}${order.data.number}` };
}

const text = z.string().trim().max(500).default("");
// Switches submit "on" when checked and nothing when off.
const toggle = z
  .literal("on")
  .optional()
  .transform((value) => value === "on");

const schema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("ship"),
    courier: text,
    tracking_number: text,
    tracking_url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full web link" })]),
  }),
  z.object({ intent: z.literal("ready") }),
  z.object({ intent: z.literal("delivered") }),
  z.object({ intent: z.literal("unfulfil") }),
  z.object({ intent: z.literal("paid"), reference: z.string().trim().min(1, "Enter the payment reference") }),
  z.object({ intent: z.literal("cancel"), reason: text, restock: toggle, notify: toggle }),
  z.object({
    intent: z.literal("refund"),
    amount: z.string().transform((value, ctx) => {
      const cents = parseMoney(value);
      if (cents) return cents;
      ctx.addIssue({ code: "custom", message: "Enter an amount, for example 129.50" });
      return z.NEVER;
    }),
    reason: text,
    restock: toggle,
  }),
  z.object({ intent: z.literal("note"), message: z.string().trim().min(1, "Write a note first").max(2000) }),
  z.object({ intent: z.literal("resolve") }),
]);

const PAYMENT_PROBLEMS: Record<string, string> = {
  amount_mismatch: "The amount does not match the order total.",
  already_paid: "This order was already paid.",
  duplicate: "That reference has already been used for this order.",
  order_not_found: "Order not found.",
};

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user } = context.get(sessionContext);
  const { env, ctx } = context.get(cloudflareContext);
  const fail = (error: string) => data<ActionResult>({ error }, { status: 400 });
  const id = params.id;

  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return fail(Object.values(parsed.errors)[0] ?? "Check the form and try again.");
  const input = parsed.data;

  const run = async (): Promise<{ error: { message: string } | null; ok: string; email?: boolean }> => {
    const fulfil = (status: string) => db.rpc("set_fulfilment", { p_order_id: id, p_status: status });
    switch (input.intent) {
      case "ship": {
        const { error } = await db.rpc("set_fulfilment", {
          p_order_id: id,
          p_status: "shipped",
          p_courier: input.courier,
          p_tracking_number: input.tracking_number,
          p_tracking_url: input.tracking_url,
        });
        return { error, ok: "Marked as shipped", email: true };
      }
      case "ready":
        return { ...(await fulfil("ready_for_pickup")), ok: "Marked as ready for pickup", email: true };
      case "delivered":
        return { ...(await fulfil("delivered")), ok: "Order completed", email: true };
      case "unfulfil":
        return { ...(await fulfil("unfulfilled")), ok: "Moved back to unfulfilled" };
      case "paid": {
        const result = await db.rpc("mark_order_paid", { p_order_id: id, p_reference: input.reference });
        const problem =
          result.error ??
          (result.data === "confirmed" ? null : { message: PAYMENT_PROBLEMS[String(result.data)] ?? "Not marked" });
        return { error: problem, ok: "Marked as paid", email: true };
      }
      case "cancel": {
        const { error } = await db.rpc("cancel_order", {
          p_order_id: id,
          p_reason: input.reason,
          p_restock: input.restock,
          p_notify: input.notify,
        });
        return { error, ok: "Order cancelled", email: input.notify };
      }
      case "refund": {
        const { error } = await db.rpc("record_refund", {
          p_order_id: id,
          p_amount_cents: input.amount,
          p_reason: input.reason,
          p_restock: input.restock,
        });
        return { error, ok: "Refund recorded", email: true };
      }
      case "note": {
        const { error } = await db
          .from("order_events")
          .insert({ order_id: id, kind: "note", message: input.message, actor_id: user?.id });
        return { error, ok: "Note added" };
      }
      case "resolve": {
        const { error } = await db.from("orders").update({ needs_attention: null }).eq("id", id);
        return { error, ok: "Marked as resolved" };
      }
    }
  };

  const result = await run();
  if (result.error) return fail(result.error.message);
  if (result.email) ctx.waitUntil(flushOutbox(env));
  return data<ActionResult>({ ok: result.ok });
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-card min-w-0 rounded-lg border p-4">
      <h2 className="mb-3 text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "border-t pt-2 text-base font-bold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/** 082 123 4567 -> 27821234567, the form wa.me needs. */
const whatsappNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "27");

export default function OrderPage({ loaderData }: Route.ComponentProps) {
  const { order, store, number } = loaderData;
  const fetcher = useFetcher<ActionResult>();
  const noteFetcher = useFetcher<ActionResult>();
  const noteForm = useRef<HTMLFormElement>(null);
  useResultToast(fetcher.data);
  useResultToast(noteFetcher.data);
  useEffect(() => {
    if (noteFetcher.data?.ok) noteForm.current?.reset();
  }, [noteFetcher.data]);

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

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText([name, ...addressLines, order.phone].filter(Boolean).join("\n"));
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy. Select the address and copy it instead.");
    }
  };

  return (
    <>
      <div className="grid gap-4 print:hidden">
        <PageHeader
          title={`Order ${number}`}
          back={{ to: "/admin/orders", label: "Orders" }}
          description={
            <span className="flex flex-wrap items-center gap-2">
              {formatDateTime(order.created_at)}
              {order.cancelled_at ? (
                <StatusBadge tone="danger">Cancelled</StatusBadge>
              ) : (
                <>
                  {orderPaymentBadge(order.payment_status)}
                  {orderFulfilmentBadge(order.fulfilment_status)}
                </>
              )}
            </span>
          }
          actions={
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden />
              Print packing slip
            </Button>
          }
        />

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

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid gap-4">
            {order.customer_note && (
              <Alert>
                <MessageCircle aria-hidden />
                <AlertTitle>Note from customer</AlertTitle>
                <AlertDescription className="whitespace-pre-wrap">{order.customer_note}</AlertDescription>
              </Alert>
            )}

            <Panel title="Items to pack">
              <ul className="divide-y">
                {order.order_items.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0">
                    <StoredImage path={item.image_path} alt="" sizes="5rem" className="size-20 shrink-0 rounded-md" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold break-words">{item.title}</p>
                      {item.variant_title && item.variant_title !== "Default" && <p>{item.variant_title}</p>}
                      <p className="text-muted-foreground text-sm">
                        {item.sku && `${item.sku}, `}
                        {formatMoney(item.unit_price_cents)} each
                      </p>
                    </div>
                    <p
                      className={cn(
                        "font-heading shrink-0 rounded-md px-3 py-2 text-xl font-medium tabular-nums",
                        item.quantity > 1 ? "bg-primary text-primary-foreground" : "bg-muted",
                      )}
                    >
                      <span className="sr-only">Quantity </span>
                      {item.quantity}
                      <span aria-hidden>×</span>
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>

            <OrderActions order={order} fetcher={fetcher} />

            <Panel title="Payment">
              <dl className="grid gap-2 text-sm">
                <Row label="Subtotal" value={formatMoney(order.subtotal_cents)} />
                {order.discount_cents > 0 && (
                  <Row
                    label={order.discount_label ? `Discount (${order.discount_label})` : "Discount"}
                    value={`-${formatMoney(order.discount_cents)}`}
                  />
                )}
                <Row
                  label={order.shipping_name || "Shipping"}
                  value={order.shipping_cents ? formatMoney(order.shipping_cents) : "Free"}
                />
                <Row label="Total" value={formatMoney(order.total_cents)} strong />
                {order.refunded_cents > 0 && <Row label="Refunded" value={`-${formatMoney(order.refunded_cents)}`} />}
              </dl>
              {(order.payments.length > 0 || order.refunds.length > 0) && (
                <ul className="mt-3 divide-y border-t text-sm">
                  {order.payments.map((payment) => (
                    <li key={payment.id} className="py-2">
                      {formatMoney(payment.amount_cents)} via {payment.provider}
                      {payment.status === "mismatch" && <span className="text-destructive"> (wrong amount)</span>}
                      <span className="text-muted-foreground block break-all">
                        {formatDateTime(payment.created_at)}, reference {payment.provider_payment_id}
                      </span>
                    </li>
                  ))}
                  {order.refunds.map((refund) => (
                    <li key={refund.id} className="py-2">
                      {formatMoney(refund.amount_cents)} refunded{refund.restocked && ", items restocked"}
                      <span className="text-muted-foreground block">
                        {formatDateTime(refund.created_at)}
                        {refund.reason && `, ${refund.reason}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid gap-4">
            <Panel title={pickup ? "Pickup" : "Deliver to"}>
              {pickup ? (
                <p>
                  {name} collects from {store.pickup_name || store.store_name}
                  <span className="text-muted-foreground block">{store.pickup_address}</span>
                </p>
              ) : (
                <>
                  <address className="not-italic">
                    <span className="block font-bold">{name}</span>
                    {addressLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                  <Button variant="outline" className="mt-3" onClick={copyAddress}>
                    <Copy aria-hidden />
                    Copy address
                  </Button>
                </>
              )}
              <p className="text-muted-foreground mt-3 text-sm">{order.shipping_name}</p>
              {order.tracking_number && (
                <p className="text-sm break-all">
                  {order.courier} {order.tracking_number}
                  {order.tracking_url && (
                    <a
                      href={order.tracking_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand block underline"
                    >
                      Track parcel
                    </a>
                  )}
                </p>
              )}
            </Panel>

            <Panel title="Customer">
              <p className="font-bold">
                {order.customer_id ? (
                  <Link to={`/admin/customers/${order.customer_id}`} className="underline underline-offset-4">
                    {name}
                  </Link>
                ) : (
                  name
                )}
              </p>
              <p className="text-muted-foreground text-sm break-all">{order.email}</p>
              <p className="text-muted-foreground text-sm">{order.phone}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <a href={`mailto:${order.email}?subject=${encodeURIComponent(`Your order ${number}`)}`}>
                    <Mail aria-hidden />
                    Email
                  </a>
                </Button>
                {order.phone && (
                  <>
                    <Button asChild variant="outline">
                      <a href={`tel:${order.phone.replace(/\s/g, "")}`}>
                        <Phone aria-hidden />
                        Call
                      </a>
                    </Button>
                    <Button asChild variant="outline">
                      <a href={`https://wa.me/${whatsappNumber(order.phone)}`} target="_blank" rel="noreferrer">
                        <MessageCircle aria-hidden />
                        WhatsApp
                      </a>
                    </Button>
                  </>
                )}
              </div>
            </Panel>

            <Panel title="Timeline">
              <noteFetcher.Form ref={noteForm} method="post" className="grid gap-2">
                <FormField label="Add a note" name="message" multiline required rows={2} />
                <SubmitButton
                  fetcher={noteFetcher}
                  name="intent"
                  value="note"
                  variant="outline"
                  className="justify-self-start"
                >
                  Add note
                </SubmitButton>
              </noteFetcher.Form>
              <ol className="mt-4 divide-y text-sm">
                {order.order_events.map((event) => (
                  <li key={event.id} className="py-2">
                    <p className="break-words whitespace-pre-wrap">{event.message}</p>
                    <p className="text-muted-foreground">
                      {event.kind === "note" && "Note, "}
                      {formatDateTime(event.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>
        </div>
      </div>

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
