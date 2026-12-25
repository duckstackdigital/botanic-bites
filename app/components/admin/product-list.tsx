import { Link } from "react-router";
import { ChevronDown } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Spinner } from "~/components/ui/spinner";
import { formatMoney, pluralise } from "~/lib/format";
import { ConfirmAction } from "./confirm-action";
import { statusLabel } from "./product-status";
import { StatusBadge } from "./status-badge";

export type ProductRow = {
  id: string;
  title: string;
  status: string;
  image: string | null;
  /** Null when stock is not counted. */
  stock: number | null;
  variantCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  soldOut: boolean;
};

export type BulkStatus = "active" | "unlisted" | "draft" | "archived";

type Props = {
  rows: ProductRow[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  /** Gets only the products on screen: a selection can outlive a search or a page change. */
  onBulk: (status: BulkStatus, ids: string[]) => void;
  busy: boolean;
};

const price = ({ minPrice, maxPrice }: ProductRow) => {
  if (minPrice === null || maxPrice === null) return "No price";
  return minPrice === maxPrice ? formatMoney(minPrice) : `${formatMoney(minPrice)} to ${formatMoney(maxPrice)}`;
};

const stock = (row: ProductRow) => {
  if (row.stock === null) return "Stock not counted";
  return row.variantCount > 1
    ? `${row.stock} in stock across ${pluralise(row.variantCount, "variant")}`
    : `${row.stock} in stock`;
};

/**
 * Selectable product rows: the tick box and the link are separate touch targets. The columns depend on the width of the
 * list, not of the screen, because the menu beside it takes up much of a tablet.
 */
export function ProductList({ rows, selected, onSelect, onBulk, busy }: Props) {
  const ids = rows.map((row) => row.id);
  const chosen = ids.filter((id) => selected.includes(id));
  const allChosen = chosen.length === ids.length;

  return (
    <div className="bg-card rounded-lg border">
      <label htmlFor="select-all-products" className="flex min-h-11 items-center gap-3 border-b px-4 text-sm">
        <Checkbox
          id="select-all-products"
          checked={allChosen ? true : chosen.length ? "indeterminate" : false}
          onCheckedChange={() => onSelect(allChosen ? [] : ids)}
        />
        Select all on this page
      </label>
      <ul className="@container divide-y">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center">
            <label htmlFor={`select-${row.id}`} className="flex min-h-16 items-center self-stretch px-4">
              <Checkbox
                id={`select-${row.id}`}
                aria-label={`Select ${row.title}`}
                checked={selected.includes(row.id)}
                onCheckedChange={(checked) =>
                  onSelect(checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))
                }
              />
            </label>
            <Link
              to={`/admin/products/${row.id}`}
              className="hover:bg-muted/50 flex min-w-0 flex-1 items-center gap-3 py-3 pr-4"
            >
              <StoredImage path={row.image} alt="" sizes="4rem" className="size-16 shrink-0 rounded-md" />
              <span className="grid min-w-0 flex-1 gap-1 @4xl:grid-cols-[minmax(0,1fr)_7rem_14rem_10rem] @4xl:items-center @4xl:gap-4">
                <span className="line-clamp-2 font-medium @4xl:line-clamp-1">{row.title}</span>
                <span className="flex gap-1 empty:hidden @4xl:empty:block">
                  {row.status !== "active" && <StatusBadge tone="neutral">{statusLabel(row.status)}</StatusBadge>}
                  {row.soldOut && <StatusBadge tone="warning">Sold out</StatusBadge>}
                </span>
                <span className="text-muted-foreground flex gap-2 text-sm @4xl:contents">
                  <span className="empty:hidden @4xl:empty:block">{row.soldOut ? "" : stock(row)}</span>
                  <span className="text-foreground tabular-nums @4xl:text-right">{price(row)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {chosen.length > 0 && (
        <div className="bg-card motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-2 rounded-b-lg border-t p-3 motion-safe:duration-200 md:bottom-0">
          <p className="mr-auto flex items-center gap-2 text-sm" role="status">
            {busy && <Spinner />}
            {chosen.length} selected
          </p>
          <Button size="sm" disabled={busy} onClick={() => onBulk("active", chosen)}>
            Publish
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" disabled={busy}>
                More
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="min-h-11" onSelect={() => onBulk("unlisted", chosen)}>
                Unlist
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" onSelect={() => onBulk("draft", chosen)}>
                Move to draft
              </DropdownMenuItem>
              <ConfirmAction
                trigger={
                  // Keeps the menu, and so this question, open.
                  <DropdownMenuItem className="min-h-11" onSelect={(event) => event.preventDefault()}>
                    Archive
                  </DropdownMenuItem>
                }
                title={`Archive ${pluralise(chosen.length, "product")}?`}
                description="They leave the shop but keep their stock and order history."
                action="Archive"
                onConfirm={() => onBulk("archived", chosen)}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
