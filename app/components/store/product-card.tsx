import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { Badge } from "~/components/ui/badge";
import { formatMoney } from "~/lib/format";
import { cn } from "~/lib/utils";

/** Row shape of the storefront_products view, limited to what a card shows. */
export type ProductCardData = {
  handle: string;
  title: string;
  image_path: string | null;
  image_alt: string | null;
  price_min_cents: number;
  price_max_cents: number;
  compare_at_price_cents: number | null;
  in_stock: boolean;
  units_available: number;
};

/** Columns to select for a product card. */
export const PRODUCT_CARD_COLUMNS =
  "id, handle, title, image_path, image_alt, price_min_cents, price_max_cents, compare_at_price_cents, in_stock, units_available";

export function ProductCard({ product, priority }: { product: ProductCardData; priority?: boolean }) {
  const onSale = product.in_stock && product.compare_at_price_cents != null;
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg">
        <StoredImage
          path={product.image_path}
          alt={product.image_alt || product.title}
          sizes="(min-width: 80rem) 19rem, (min-width: 48rem) 30vw, 50vw"
          priority={priority}
          className={cn(
            "size-full transition-transform duration-500 group-hover:scale-[1.03]",
            !product.in_stock && "opacity-60 grayscale-[0.4]",
          )}
        />
        {!product.in_stock ? (
          <Badge variant="secondary" className="absolute top-2 left-2">
            Sold out
          </Badge>
        ) : onSale ? (
          <Badge className="bg-highlight text-highlight-foreground absolute top-2 left-2">Sale</Badge>
        ) : product.units_available <= 2 ? (
          <Badge variant="secondary" className="absolute top-2 left-2">
            {product.units_available === 1 ? "Last one" : "Last two"}
          </Badge>
        ) : null}
      </div>
      <h3 className="mt-3 font-sans text-[0.95rem] leading-snug text-pretty">
        <Link to={`/products/${product.handle}`} prefetch="intent" className="after:absolute after:inset-0">
          {product.title}
        </Link>
      </h3>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
        <span className={cn("font-bold", onSale && "text-highlight")}>
          {product.price_max_cents > product.price_min_cents && "From "}
          {formatMoney(product.price_min_cents)}
        </span>
        {onSale && product.compare_at_price_cents != null && (
          <s className="text-muted-foreground">{formatMoney(product.compare_at_price_cents)}</s>
        )}
      </p>
    </article>
  );
}

/** Two columns on phones, up to four on wide screens. */
export function ProductGrid({
  products,
  eagerCount = 2,
}: {
  products: ProductCardData[];
  /** Images loaded straight away. Pass 0 when the grid starts below the fold. */
  eagerCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-y-10">
      {products.map((product, index) => (
        <li key={product.handle}>
          <ProductCard product={product} priority={index < eagerCount} />
        </li>
      ))}
    </ul>
  );
}
