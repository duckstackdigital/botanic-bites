import { Link, useFetcher } from "react-router";
import { Check, History } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "~/components/ui/sheet";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime } from "~/lib/format";
import type { loader } from "~/routes/admin/inventory";
import { EmptyList } from "./empty-list";

const REASONS: Record<string, string> = {
  received: "Received",
  correction: "Correction",
  damaged: "Damaged",
  sale: "Sold",
  restock: "Returned to stock",
  import: "Imported",
};

type Props = {
  variantId: string;
  name: string;
  /** A count was just saved: a tick takes the icon's place for a moment. */
  saved?: boolean;
};

export function StockHistory({ variantId, name, saved }: Props) {
  const fetcher = useFetcher<typeof loader>();
  const rows = fetcher.data?.history;

  return (
    <Sheet onOpenChange={(open) => open && fetcher.load(`/admin/inventory?history=${variantId}`)}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={`Stock history, ${name}`}>
          {saved ? (
            <Check
              className="text-success motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-50 motion-safe:duration-200"
              aria-hidden
            />
          ) : (
            <History aria-hidden />
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Stock history</SheetTitle>
          <SheetDescription>{name}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {!rows ? (
            <p className="text-muted-foreground flex items-center gap-2" role="status">
              <Spinner /> Loading
            </p>
          ) : rows.length === 0 ? (
            <EmptyList
              icon="clock"
              title="No changes yet"
              text="Deliveries, sales and corrections will be listed here."
            />
          ) : (
            <ol className="divide-y">
              {rows.map((row) => (
                <li key={row.id} className="flex justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{REASONS[row.reason] ?? row.reason}</p>
                    <p className="text-muted-foreground text-sm">
                      {formatDateTime(row.at)}, {row.who}
                    </p>
                    {row.note && <p className="text-muted-foreground text-sm">{row.note}</p>}
                    {row.orderId && (
                      <Link to={`/admin/orders/${row.orderId}`} className="text-brand text-sm underline">
                        Order {row.orderNumber}
                      </Link>
                    )}
                  </div>
                  <p className="text-right tabular-nums">
                    <span className="block font-medium">
                      {row.delta > 0 ? "+" : ""}
                      {row.delta}
                    </span>
                    <span className="text-muted-foreground text-sm">now {row.stockAfter}</span>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
