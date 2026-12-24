import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import { Link } from "react-router";
import type { DailyRevenue } from "~/components/admin/revenue-chart";
import { Skeleton } from "~/components/ui/skeleton";
import { formatDate, formatMoney } from "~/lib/format";
import { cn } from "~/lib/utils";

const RevenueChart = lazy(() => import("~/components/admin/revenue-chart"));
export const PERIODS = [7, 30, 90];

export type SalesStats = {
  revenue_cents: number;
  previous_revenue_cents: number;
  orders: number;
  previous_orders: number;
  daily: DailyRevenue[] | null;
};

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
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

function change(current: number, previous: number, days: number) {
  if (previous <= 0) return current > 0 ? `No sales in the ${days} days before` : "No sales yet";
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return `Same as the previous ${days} days`;
  return `${percent > 0 ? "Up" : "Down"} ${Math.abs(percent)}% on the previous ${days} days`;
}

function PeriodSwitch({ days }: { days: number }) {
  return (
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
  );
}

/** The figures and chart, with the period switch next to the only things it changes. */
export function Sales({ days, stats }: { days: number; stats: SalesStats }) {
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
    <Section title="Sales" action={<PeriodSwitch days={days} />}>
      <dl className="grid grid-cols-2 border-b sm:grid-cols-3">
        {figures.map(([label, current, previous, show]) => (
          <div key={label} className={cn("px-4 py-3", label === "Revenue" && "col-span-2 sm:col-span-1")}>
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd className="font-heading text-2xl font-medium">{show(current)}</dd>
            {label === "Revenue" && (
              <dd className="text-muted-foreground text-sm">{change(current, previous, days)}</dd>
            )}
          </div>
        ))}
      </dl>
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
  );
}
