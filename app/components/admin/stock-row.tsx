import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { NativeSelect } from "~/components/ui/native-select";
import { Spinner } from "~/components/ui/spinner";
import { StatusBadge } from "./status-badge";
import { StockHistory } from "./stock-history";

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
  /** Paid for and still on the bench. */
  toPack: number;
  /** People to be emailed when this comes back into stock. */
  waiting: number;
};

type Props = {
  row: StockRowData;
  /** Tells the page which rows hold a count that has not been saved. */
  onDirty: (id: string, dirty: boolean) => void;
};

const toPackNote = (count: number) =>
  `${count} more on your bench ${count === 1 ? "is" : "are"} sold and waiting to be packed. Leave ${count === 1 ? "it" : "them"} out of the count.`;

export function StockRow({ row, onDirty }: Props) {
  const fetcher = useFetcher<{ ok: boolean; message: string }>();
  const [value, setValue] = useState(String(row.onHand));
  const [loaded, setLoaded] = useState(row.onHand);
  const [reason, setReason] = useState("");
  const [saved, setSaved] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  // Stock can change underneath the page (a sale, another device), so follow the new count.
  if (loaded !== row.onHand) {
    setLoaded(row.onHand);
    setValue(String(row.onHand));
    setReason("");
  }

  useEffect(() => {
    if (!fetcher.data) return;
    if (!fetcher.data.ok) {
      toast.error(fetcher.data.message, { duration: 6000 });
      return;
    }
    setSaved(true);
    const timer = setTimeout(() => setSaved(false), 1500);
    return () => clearTimeout(timer);
  }, [fetcher.data]);

  const count = Number(value) || 0;
  const changed = value !== "" && value !== String(row.onHand);
  // More plants usually means a delivery, fewer means the last count was wrong.
  const chosenReason = reason || (count > row.onHand ? "received" : "correction");
  const name = [row.product, row.variant].filter(Boolean).join(", ");
  const step = (by: number) => setValue(String(Math.min(9999, Math.max(0, count + by))));
  const emails = changed && row.waiting > 0 && row.available <= 0 && count > row.reserved;

  useEffect(() => {
    onDirty(row.id, changed);
    // The save button must not end up under the bar that appears with it.
    if (changed) controls.current?.scrollIntoView({ block: "nearest" });
    return () => onDirty(row.id, false);
  }, [row.id, changed, onDirty]);

  return (
    <li className="p-4">
      <fetcher.Form
        method="post"
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
        onSubmit={(event) => {
          if (!changed) event.preventDefault();
        }}
      >
        <input type="hidden" name="variantId" value={row.id} />
        <div className="flex min-w-0 flex-1 basis-0 items-center gap-3">
          <StoredImage path={row.image} alt="" sizes="3.5rem" className="size-14 shrink-0 rounded-md" />
          <div className="min-w-0">
            <Link to={`/admin/products/${row.productId}`} className="font-medium hover:underline">
              {row.product}
            </Link>
            <p className="text-muted-foreground text-sm empty:hidden">
              {[row.variant, row.sku && `SKU ${row.sku}`].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-1 flex gap-1 empty:hidden">
              {row.soldOut && <StatusBadge tone="danger">Sold out</StatusBadge>}
              {row.low && <StatusBadge tone="warning">Low</StatusBadge>}
            </div>
          </div>
        </div>
        <div className="self-start lg:order-1 lg:self-center">
          <StockHistory variantId={row.id} name={name} saved={saved} />
        </div>

        <div className="flex basis-full items-center justify-between gap-3 lg:basis-auto">
          <p className="text-muted-foreground text-sm tabular-nums lg:w-44 lg:text-right">
            {row.tracked ? `${Math.max(0, row.available)} for sale` : "Stock not counted"}
            {row.reserved > 0 && `, ${row.reserved} held at checkout`}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`One less, ${name}`}
              onClick={() => step(-1)}
            >
              <Minus aria-hidden />
            </Button>
            <Input
              name="quantity"
              inputMode="numeric"
              enterKeyHint="done"
              aria-label={`Plants not sold yet, ${name}`}
              className="w-16 text-center"
              value={value}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setValue(event.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`One more, ${name}`}
              onClick={() => step(1)}
            >
              <Plus aria-hidden />
            </Button>
          </div>
        </div>

        {row.toPack > 0 && <p className="text-warning basis-full text-sm lg:order-2">{toPackNote(row.toPack)}</p>}
        {emails && (
          <p className="basis-full text-sm lg:order-2" role="status">
            {row.waiting === 1 ? "1 person is" : `${row.waiting} people are`} waiting. Saving emails them.
          </p>
        )}
        {changed && (
          <div
            ref={controls}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 flex basis-full scroll-mb-40 items-center justify-end gap-2 motion-safe:duration-150 lg:order-2"
          >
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
            <Button type="submit" disabled={fetcher.state !== "idle"}>
              {fetcher.state !== "idle" && <Spinner />}
              Set to {count}
            </Button>
          </div>
        )}
        <p className="sr-only" role="status">
          {saved ? `${name}: ${fetcher.data?.message}` : ""}
        </p>
      </fetcher.Form>
    </li>
  );
}
