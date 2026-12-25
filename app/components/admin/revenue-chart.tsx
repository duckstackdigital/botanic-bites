import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "~/components/ui/chart";
import { formatMoney, pluralise } from "~/lib/format";

export type DailyRevenue = { date: string; revenue_cents: number; orders: number };

const config = { revenue_cents: { label: "Revenue", color: "var(--chart-1)" } } satisfies ChartConfig;

// `date` arrives as a timestamp without a zone that is already South African local time.
const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date.slice(0, 10)}T00:00:00Z`),
  );

const axisLabel = (cents: number) => (cents >= 100_000 ? `R${+(cents / 100_000).toFixed(1)}k` : `R${cents / 100}`);

export default function RevenueChart({ data }: { data: DailyRevenue[] }) {
  // Without any sales the scale would run from nothing to four cents.
  const top = data.some((day) => day.revenue_cents > 0) ? "auto" : 100_00;
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full sm:h-64">
      <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis
          domain={[0, top]}
          tickFormatter={axisLabel}
          tickLine={false}
          axisLine={false}
          width={46}
          allowDecimals={false}
        />
        <ChartTooltip
          content={({ active, payload }) => {
            const day = payload?.[0]?.payload as DailyRevenue | undefined;
            if (!active || !day) return null;
            return (
              <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
                <p className="text-muted-foreground">{dayLabel(day.date)}</p>
                <p className="text-sm font-bold">{formatMoney(day.revenue_cents)}</p>
                <p>{pluralise(day.orders, "order")}</p>
              </div>
            );
          }}
        />
        <Bar dataKey="revenue_cents" fill="var(--color-revenue_cents)" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  );
}
