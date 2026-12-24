import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { NativeSelect } from "~/components/ui/native-select";
import { Spinner } from "~/components/ui/spinner";
import { StatusBadge } from "./status-badge";

export type StockRowData = {
  id: string;
  productId: string;
  product: string;
  variant: string;
  sku: string;
  image: string | null;
  onHand: number;
  reserved: number;
  available: number;
  tracked: boolean;
  low: boolean;
  soldOut: boolean;
};

export function StockRow({ row, children }: { row: StockRowData; children: React.ReactNode }) {
  const fetcher = useFetcher<{ ok: boolean; message: string }>();
  const [value, setValue] = useState(String(row.onHand));
  const [loaded, setLoaded] = useState(row.onHand);
  const [reason, setReason] = useState("");
  // Stock can change underneath the page (a sale, another device), so follow the new count.
  if (loaded !== row.onHand) {
    setLoaded(row.onHand);
    setValue(String(row.onHand));
    setReason("");
  }

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.ok) toast.success(fetcher.data.message);
    else toast.error(fetcher.data.message);
  }, [fetcher.data]);

  const count = Number(value) || 0;
  const changed = value !== "" && value !== String(row.onHand);
  // More plants usually means a delivery, fewer means the last count was wrong.
  const chosenReason = reason || (count > row.onHand ? "received" : "correction");
  const name = [row.product, row.variant].filter(Boolean).join(", ");
  const step = (by: number) => setValue(String(Math.min(9999, Math.max(0, count + by))));

  return (
    <li className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center lg:gap-6">
      <div className="flex min-w-0 gap-3">
        <StoredImage path={row.image} alt="" sizes="3.5rem" className="size-14 shrink-0 rounded-md" />
        <div className="min-w-0">
          <Link to={`/admin/products/${row.productId}`} className="font-medium hover:underline">
            {row.product}
          </Link>
          <p className="text-muted-foreground text-sm">
            {[row.variant, row.sku && `SKU ${row.sku}`].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-1 flex gap-1">
            {row.soldOut && <StatusBadge tone="danger">Sold out</StatusBadge>}
            {row.low && <StatusBadge tone="warning">Low</StatusBadge>}
            {!row.tracked && <StatusBadge tone="neutral">Not counted</StatusBadge>}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-4 text-sm lg:w-64">
        {[
          ["On hand", row.onHand],
          ["Reserved", row.reserved],
          ["Available", row.tracked ? row.available : "Any"],
        ].map(([label, amount]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="text-lg tabular-nums">{amount}</dd>
          </div>
        ))}
      </dl>

      <fetcher.Form method="post" className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="variantId" value={row.id} />
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" aria-label={`One less, ${name}`} onClick={() => step(-1)}>
            <Minus aria-hidden />
          </Button>
          <Input
            name="quantity"
            inputMode="numeric"
            aria-label={`New count, ${name}`}
            className="w-20 text-center"
            value={value}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setValue(event.target.value.replace(/\D/g, "").slice(0, 4))}
          />
          <Button type="button" variant="outline" size="icon" aria-label={`One more, ${name}`} onClick={() => step(1)}>
            <Plus aria-hidden />
          </Button>
        </div>
        <NativeSelect
          name="reason"
          aria-label={`Reason, ${name}`}
          value={chosenReason}
          onChange={(event) => setReason(event.target.value)}
        >
          <option value="received">Received</option>
          <option value="correction">Correction</option>
          <option value="damaged">Damaged</option>
        </NativeSelect>
        <Button type="submit" disabled={!changed || fetcher.state !== "idle"}>
          {fetcher.state !== "idle" && <Spinner />}
          Save
        </Button>
        {children}
      </fetcher.Form>
    </li>
  );
}
