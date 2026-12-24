import { TriangleAlert } from "lucide-react";
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import { Link } from "react-router";
import { customerName, getOrderPrefix } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import type { DailyRevenue } from "~/components/admin/revenue-chart";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Skeleton } from "~/components/ui/skeleton";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney, pluralise } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/dashboard";

const RevenueChart = lazy(() => import("~/components/admin/revenue-chart"));
const PERIODS = [7, 30, 90];

type Stats = {
  revenue_cents: number;
  previous_revenue_cents: number;
  orders: number;
  previous_orders: number;
  to_fulfil: number;
  daily: DailyRevenue[] | null;
  top_products: { product_id: string | null; title: string; units: number; revenue_cents: number }[];
  low_stock: { variant_id: string; product_id: string; title: string; variant_title: string; available: number }[];
};

export function meta() {
  return [{ title: "Home | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const requested = Number(url.searchParams.get("days"));
  const days = PERIODS.includes(requested) ? requested : 30;
  const columns = "id, number, first_name, last_name, email, shipping_kind, paid_at, needs_attention, total_cents";
  const [stats, toPack, attention, prefix] = await Promise.all([
    db.rpc("dashboard_stats", { p_days: days }),
    db
      .from("orders")
      .select(columns)
      .in("payment_status", ["paid", "partially_refunded"])
      .eq("fulfilment_status", "unfulfilled")
      .is("cancelled_at", null)
      .order("paid_at")
      .limit(8),
    db.from("orders").select(columns).not("needs_attention", "is", null).order("created_at").limit(20),
    getOrderPrefix(db),
  ]);
  return {
    days,
    prefix,
    stats: must(stats) as unknown as Stats,
    toPack: must(toPack),
    attention: must(attention),
  };
}

function change(current: number, previous: number, days: number) {
  if (previous <= 0) return current > 0 ? `No sales in the ${days} days before` : "No sales yet";
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return `Same as the previous ${days} days`;
  return `${percent > 0 ? "Up" : "Down"} ${Math.abs(percent)}% on the previous ${days} days`;
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-lg font-medium">{title}</h2>
        {action}
      </div>
      <div className="bg-card rounded-lg border">{children}</div>
    </section>
  );
}

const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground px-4 py-6">{children}</p>
);

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { days, prefix, stats, toPack, attention } = loaderData;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const average = (revenue: number, orders: number) => (orders ? Math.round(revenue / orders) : 0);
  const figures = [
    ["Revenue", stats.revenue_cents, stats.previous_revenue_cents, formatMoney],
    ["Orders", stats.orders, stats.previous_orders, String],
    [
      "Average order",
      average(stats.revenue_cents, stats.orders),
      average(stats.previous_revenue_cents, stats.previous_orders),
      formatMoney,
    ],
  ] as const;
  const daily = stats.daily ?? [];
  const skeleton = <Skeleton className="h-56 w-full sm:h-64" />;

  return (
    <>
      <PageHeader
        title="Home"
        actions={
          <nav aria-label="Period" className="bg-muted flex rounded-md p-1">
            {PERIODS.map((period) => (
              <Link
                key={period}
                to={`?days=${period}`}
                preventScrollReset
                aria-current={period === days ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center rounded px-3 text-sm pointer-coarse:min-h-11",
                  period === days ? "bg-card font-bold shadow-xs" : "text-muted-foreground",
                )}
              >
                {period} days
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid gap-6">
        {attention.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>{pluralise(attention.length, "order")} need your attention</AlertTitle>
            <AlertDescription>
              <ul className="w-full">
                {attention.map((order) => (
                  <li key={order.id}>
                    <Link to={`/admin/orders/${order.id}`} className="block py-2 underline-offset-4 hover:underline">
                      <strong>
                        {prefix}
                        {order.number}
                      </strong>{" "}
                      {order.needs_attention}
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
                    <span className="self-center tabular-nums">{formatMoney(order.total_cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <dl className="bg-card grid gap-px overflow-hidden rounded-lg border sm:grid-cols-3 sm:divide-x">
          {figures.map(([label, current, previous, show]) => (
            <div key={label} className="px-4 py-3">
              <dt className="text-muted-foreground text-sm">{label}</dt>
              <dd className="font-heading text-2xl font-medium">{show(current)}</dd>
              <dd className="text-muted-foreground text-sm">{change(current, previous, days)}</dd>
            </div>
          ))}
        </dl>

        <Section title="Revenue by day">
          <div className="p-3">
            {mounted ? (
              <Suspense fallback={skeleton}>
                <RevenueChart data={daily} />
              </Suspense>
            ) : (
              skeleton
            )}
            <table className="sr-only">
              <caption>Revenue by day</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Revenue</th>
                  <th>Orders</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((day) => (
                  <tr key={day.date}>
                    <td>{formatDate(day.date)}</td>
                    <td>{formatMoney(day.revenue_cents)}</td>
                    <td>{day.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Low stock">
            {stats.low_stock.length === 0 ? (
              <Nothing>Nothing is running low.</Nothing>
            ) : (
              <ul className="divide-y">
                {stats.low_stock.map((item) => (
                  <li key={item.variant_id}>
                    <Link
                      to={`/admin/products/${item.product_id}`}
                      className="hover:bg-muted/50 flex min-h-12 items-center justify-between gap-3 px-4 py-2"
                    >
                      <span className="min-w-0">
                        {item.title}
                        {item.variant_title && <span className="text-muted-foreground"> {item.variant_title}</span>}
                      </span>
                      <span className={cn("shrink-0 text-sm", item.available <= 0 && "text-destructive")}>
                        {item.available <= 0 ? "Sold out" : `${item.available} left`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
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
