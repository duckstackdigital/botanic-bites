import { Link } from "react-router";
import { cn } from "~/lib/utils";

type Variant = {
  id: string;
  title: string;
  stock_on_hand: number;
  stock_reserved: number;
  products: { id: string; title: string; status: string; option_names: string[] };
};

const SHOWN = 5;

/** Plants with a few left come first: they can still be saved from selling out unnoticed. */
export function lowStock(variants: Variant[], threshold: number) {
  const rows = variants
    .map((v) => ({
      id: v.id,
      productId: v.products.id,
      live: v.products.status === "active",
      title: v.products.title,
      variant: v.products.option_names.length ? v.title : "",
      available: Math.max(v.stock_on_hand - v.stock_reserved, 0),
    }))
    .filter((row) => row.available <= threshold);
  const items = rows
    .filter((row) => row.live)
    .sort(
      (a, b) =>
        Number(a.available === 0) - Number(b.available === 0) ||
        a.available - b.available ||
        a.title.localeCompare(b.title),
    )
    .slice(0, SHOWN);
  // Counted as the Stock page counts them, drafts included, so the link and its page agree.
  const soldOut = rows.filter((row) => row.available === 0).length;
  return { items, soldOut, moreSoldOut: soldOut > items.filter((row) => row.available === 0).length };
}

export function LowStock({ items, soldOut, moreSoldOut }: ReturnType<typeof lowStock>) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to={`/admin/products/${item.productId}`}
            className="hover:bg-muted/50 flex min-h-12 items-center justify-between gap-3 px-4 py-2"
          >
            <span className="min-w-0">
              {item.title}
              {item.variant && <span className="text-muted-foreground"> {item.variant}</span>}
            </span>
            <span className={cn("shrink-0 text-sm", item.available === 0 && "text-muted-foreground")}>
              {item.available === 0 ? "Sold out" : `${item.available} left`}
            </span>
          </Link>
        </li>
      ))}
      {moreSoldOut && (
        <li>
          <Link to="/admin/inventory?status=sold-out" className="text-brand flex min-h-12 items-center px-4 underline">
            See all {soldOut} sold out
          </Link>
        </li>
      )}
    </ul>
  );
}
