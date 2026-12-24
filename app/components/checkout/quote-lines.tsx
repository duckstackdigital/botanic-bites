import { PlantName } from "~/components/store/plant-name";
import { StoredImage } from "~/components/stored-image";
import { formatMoney } from "~/lib/format";

export type SummaryLine = {
  key: string;
  title: string;
  variantTitle: string;
  imagePath: string | null;
  quantity: number;
  subtotalCents: number;
  totalCents: number;
};

/** True when a discount covers some lines and not others. Otherwise the discount row says it once for all of them. */
export const isPartlyDiscounted = (lines: { discounted: boolean }[]) =>
  lines.some((line) => line.discounted) && lines.some((line) => !line.discounted);

/** Read-only item list for checkout and order pages. */
export function QuoteLines({ lines }: { lines: SummaryLine[] }) {
  const showSaving = isPartlyDiscounted(lines.map((line) => ({ discounted: line.totalCents < line.subtotalCents })));
  return (
    <ul className="divide-y">
      {lines.map((line) => (
        <li key={line.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <StoredImage path={line.imagePath} alt="" sizes="4rem" className="h-20 w-15 shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="leading-snug">
              <PlantName title={line.title} layout="inline" />
            </p>
            <p className="text-muted-foreground mt-0.5">
              {line.variantTitle && `${line.variantTitle}, `}
              {line.quantity} {line.quantity === 1 ? "item" : "items"}
            </p>
          </div>
          <p className="text-right text-sm tabular-nums">
            {showSaving && line.totalCents < line.subtotalCents && (
              <s className="text-muted-foreground block">{formatMoney(line.subtotalCents)}</s>
            )}
            {formatMoney(showSaving ? line.totalCents : line.subtotalCents)}
          </p>
        </li>
      ))}
    </ul>
  );
}
