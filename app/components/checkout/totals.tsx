import { formatMoney } from "~/lib/format";

type Props = {
  subtotalCents: number;
  discountCents: number;
  discountLabel?: string | null;
  /** Null while delivery has not been chosen yet. */
  shippingCents: number | null;
  shippingLabel?: string;
  /** Says what delivery will cost before it has been chosen. */
  shippingText?: string;
  /** Sits next to the discount, for removing it. */
  discountAction?: React.ReactNode;
  totalLabel?: string;
  totalCents: number;
  refundedCents?: number;
};

export function Totals({
  subtotalCents,
  discountCents,
  discountLabel,
  shippingCents,
  shippingLabel = "Delivery",
  shippingText = "Worked out at checkout",
  discountAction,
  totalLabel = "Total",
  totalCents,
  refundedCents = 0,
}: Props) {
  return (
    <dl className="grid gap-2 text-sm tabular-nums">
      <Row label="Subtotal" value={formatMoney(subtotalCents)} />
      {discountCents > 0 && (
        <Row
          label={
            <>
              {discountLabel ? `Discount (${discountLabel})` : "Discount"}
              {discountAction}
            </>
          }
          value={`−${formatMoney(discountCents)}`}
          className="text-highlight"
        />
      )}
      <Row
        label={shippingLabel}
        value={shippingCents === null ? shippingText : shippingCents === 0 ? "Free" : formatMoney(shippingCents)}
      />
      <Row label={totalLabel} value={formatMoney(totalCents)} className="border-t pt-3 text-lg font-bold" />
      {refundedCents > 0 && <Row label="Refunded" value={`−${formatMoney(refundedCents)}`} />}
    </dl>
  );
}

function Row({ label, value, className = "" }: { label: React.ReactNode; value: string; className?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${className}`}>
      <dt>{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
