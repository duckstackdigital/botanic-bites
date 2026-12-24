import { History } from "lucide-react";
import { Link, useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "~/components/ui/sheet";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime } from "~/lib/format";
import type { loader } from "~/routes/admin/inventory";

const REASONS: Record<string, string> = {
  received: "Received",
  correction: "Correction",
  damaged: "Damaged",
  sale: "Sold",
  restock: "Returned to stock",
  import: "Imported",
};

export function StockHistory({ variantId, name }: { variantId: string; name: string }) {
  const fetcher = useFetcher<typeof loader>();
  const rows = fetcher.data?.history;

  return (
    <Sheet onOpenChange={(open) => open && fetcher.load(`/admin/inventory?history=${variantId}`)}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={`Stock history, ${name}`}>
          <History aria-hidden />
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
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No changes yet</EmptyTitle>
                <EmptyDescription>Deliveries, sales and corrections will be listed here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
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
