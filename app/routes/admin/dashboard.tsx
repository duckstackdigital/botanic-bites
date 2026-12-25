import type { ReactNode } from "react";
import { Link } from "react-router";
import { LowStock, lowStock } from "~/components/admin/dashboard-low-stock";
import { PERIODS, Sales, type SalesStats, Section } from "~/components/admin/dashboard-sales";
import { customerName, getOrderPrefix } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import { ChevronRight, MessageCircle, TriangleAlert } from "~/components/icons";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney, pluralise } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/dashboard";

type Stats = SalesStats & {
  to_fulfil: number;
  top_products: { product_id: string | null; title: string; units: number; revenue_cents: number }[];
};

export function meta() {
  return [{ title: "Home | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const requested = Number(url.searchParams.get("days"));
  const days = PERIODS.includes(requested) ? requested : 30;
  const columns =
    "id, number, first_name, last_name, email, shipping_kind, paid_at, customer_note, order_items(quantity)";
  const [stats, toPack, attention, unrefunded, messages, pickups, variants, settings, prefix] = await Promise.all([
    db.rpc("dashboard_stats", { p_days: days }),
    db
      .from("orders")
      .select(columns)
      .in("payment_status", ["paid", "partially_refunded"])
      .eq("fulfilment_status", "unfulfilled")
      .is("cancelled_at", null)
      .order("paid_at")
      .limit(8),
    db
      .from("orders")
      .select("id, number, needs_attention")
      .not("needs_attention", "is", null)
      .order("created_at")
      .limit(20),
    db
      .from("orders")
      .select("id, number, total_cents, refunded_cents")
      .not("cancelled_at", "is", null)
      .in("payment_status", ["paid", "partially_refunded"])
      .order("cancelled_at")
      .limit(20),
    db.from("contact_messages").select("id", { count: "exact", head: true }).is("handled_at", null),
    db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("fulfilment_status", "ready_for_pickup")
      .is("cancelled_at", null),
    db
      .from("product_variants")
      .select("id, title, stock_on_hand, stock_reserved, products!inner(id, title, status, option_names)")
      .eq("track_inventory", true)
      .eq("allow_backorder", false)
      .neq("products.status", "archived"),
    db.from("store_settings").select("low_stock_threshold").single(),
    getOrderPrefix(db),
  ]);
  return {
    days,
    prefix,
    stats: must(stats) as unknown as Stats,
    toPack: must(toPack),
    attention: [
      ...must(unrefunded).map((order) => ({
        key: `refund-${order.id}`,
        id: order.id,
        number: order.number,
        text: `${formatMoney(order.total_cents - order.refunded_cents)} still to refund`,
      })),
      ...must(attention).map((order) => ({
        key: order.id,
        id: order.id,
        number: order.number,
        text: order.needs_attention,
      })),
    ],
    messages: messages.count ?? 0,
    pickups: pickups.count ?? 0,
    lowStock: lowStock(must(variants), must(settings).low_stock_threshold),
  };
}

const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground px-4 py-6">{children}</p>
);

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { days, prefix, stats, toPack, attention, messages, pickups, lowStock } = loaderData;

  return (
    <>
      <PageHeader title="Home" />

      <div className="grid gap-6">
        {attention.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>
              {pluralise(attention.length, "thing")} need{attention.length === 1 ? "s" : ""} your attention
            </AlertTitle>
            <AlertDescription>
              <ul className="w-full">
                {attention.map((order) => (
                  <li key={order.key}>
                    <Link to={`/admin/orders/${order.id}`} className="block py-2 underline-offset-4 hover:underline">
                      <strong>
                        {prefix}
                        {order.number}
                      </strong>{" "}
                      {order.text}
                    </Link>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <Section
          title={`To pack (${stats.to_fulfil})`}
          action={
            <Link to="/admin/orders" className="text-brand flex min-h-11 items-center text-sm underline">
              All orders
            </Link>
          }
        >
          {toPack.length === 0 ? (
            <Nothing>Everything is packed. New paid orders will show up here.</Nothing>
          ) : (
            <ul className="divide-y">
              {toPack.map((order) => (
                <li key={order.id}>
                  <Link to={`/admin/orders/${order.id}`} className="hover:bg-muted/50 flex min-h-14 gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">
                        {prefix}
                        {order.number} {customerName(order)}
                      </span>
                      <span className="text-muted-foreground block text-sm">
                        {order.shipping_kind === "pickup" ? "Pickup" : "Delivery"}
                        {order.paid_at && `, paid ${formatDate(order.paid_at)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {order.customer_note && (
                        <>
                          <MessageCircle className="text-warning size-4" aria-hidden />
                          <span className="sr-only">Has a note</span>
                        </>
                      )}
                      {pluralise(
                        order.order_items.reduce((sum, item) => sum + item.quantity, 0),
                        "plant",
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {(messages > 0 || pickups > 0) && (
          <ul className="bg-card divide-y rounded-lg border">
            {[
              { count: messages, to: "/admin/messages", label: `${pluralise(messages, "message")} to answer` },
              {
                count: pickups,
                to: "/admin/orders?status=sent",
                label: `${pluralise(pickups, "order")} waiting to be collected`,
              },
            ]
              .filter((row) => row.count > 0)
              .map((row) => (
                <li key={row.to}>
                  <Link to={row.to} className="hover:bg-muted/50 flex min-h-12 items-center gap-3 px-4">
                    <span className="flex-1">{row.label}</span>
                    <ChevronRight className="text-muted-foreground size-4" aria-hidden />
                  </Link>
                </li>
              ))}
          </ul>
        )}

        <Sales days={days} stats={stats} />

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Low stock">
            {lowStock.items.length === 0 ? <Nothing>Nothing is running low.</Nothing> : <LowStock {...lowStock} />}
          </Section>
          <Section title="Top products">
            {stats.top_products.length === 0 ? (
              <Nothing>No sales in this period yet.</Nothing>
            ) : (
              <ol className="divide-y">
                {stats.top_products.map((product) => (
                  <li
                    key={product.product_id ?? product.title}
                    className="flex min-h-12 items-center justify-between gap-3 px-4 py-2"
                  >
                    <span className="min-w-0">
                      {product.product_id ? (
                        <Link to={`/admin/products/${product.product_id}`} className="hover:underline">
                          {product.title}
                        </Link>
                      ) : (
                        product.title
                      )}
                      <span className="text-muted-foreground block text-sm">{product.units} sold</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatMoney(product.revenue_cents)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
