import { Link } from "react-router";
import { toast } from "sonner";
import { Copy, Mail } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import type { Tables } from "~/lib/database.types";
import { formatDateTime, formatMoney } from "~/lib/format";
import { cn } from "~/lib/utils";
import { PhoneButtons } from "./contact-buttons";

type PanelProps = { title: string; action?: React.ReactNode; className?: string; children: React.ReactNode };

export function Panel({ title, action, className, children }: PanelProps) {
  return (
    <section className={cn("bg-card min-w-0 rounded-lg border p-4", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ItemsPanel({
  title,
  items,
  className,
}: {
  title: string;
  items: Tables<"order_items">[];
  className?: string;
}) {
  return (
    <Panel title={title} className={className}>
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0">
            <StoredImage path={item.image_path} alt="" sizes="5rem" className="size-20 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <p className="font-bold break-words">{item.title}</p>
              {item.variant_title && item.variant_title !== "Default" && <p>{item.variant_title}</p>}
              <p className="text-muted-foreground text-sm">
                {item.sku && `${item.sku}, `}
                {formatMoney(item.unit_price_cents)} each
              </p>
            </div>
            <p
              className={cn(
                "font-heading shrink-0 rounded-md px-3 py-2 text-xl font-medium tabular-nums",
                item.quantity > 1 ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              <span className="sr-only">Quantity </span>
              {item.quantity}
              <span aria-hidden>×</span>
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "border-t pt-2 text-base font-bold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

type PaymentProps = {
  order: Tables<"orders"> & { payments: Tables<"payments">[]; refunds: Tables<"refunds">[] };
  className?: string;
};

export function PaymentPanel({ order, className }: PaymentProps) {
  return (
    <Panel title="Payment" className={className}>
      <dl className="grid gap-2 text-sm">
        <Row label="Subtotal" value={formatMoney(order.subtotal_cents)} />
        {order.discount_cents > 0 && (
          <Row
            label={order.discount_label ? `Discount (${order.discount_label})` : "Discount"}
            value={`-${formatMoney(order.discount_cents)}`}
          />
        )}
        <Row
          label={order.shipping_name || "Shipping"}
          value={order.shipping_cents ? formatMoney(order.shipping_cents) : "Free"}
        />
        <Row label="Total" value={formatMoney(order.total_cents)} strong />
        {order.refunded_cents > 0 && <Row label="Refunded" value={`-${formatMoney(order.refunded_cents)}`} />}
      </dl>
      {(order.payments.length > 0 || order.refunds.length > 0) && (
        <ul className="mt-3 divide-y border-t text-sm">
          {order.payments.map((payment) => (
            <li key={payment.id} className="py-2">
              {formatMoney(payment.amount_cents)} via {payment.provider}
              {payment.status === "mismatch" && <span className="text-destructive"> (wrong amount)</span>}
              <span className="text-muted-foreground block break-all">
                {formatDateTime(payment.created_at)}, reference {payment.provider_payment_id}
              </span>
            </li>
          ))}
          {order.refunds.map((refund) => (
            <li key={refund.id} className="py-2">
              {formatMoney(refund.amount_cents)} refunded{refund.restocked && ", items restocked"}
              <span className="text-muted-foreground block">
                {formatDateTime(refund.created_at)}
                {refund.reason && `, ${refund.reason}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

type DeliveryProps = {
  order: Tables<"orders">;
  name: string;
  addressLines: string[];
  pickupAt: { name: string; address: string };
  className?: string;
};

export function DeliveryPanel({ order, name, addressLines, pickupAt, className }: DeliveryProps) {
  const pickup = order.shipping_kind === "pickup";
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText([name, ...addressLines, order.phone].filter(Boolean).join("\n"));
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy. Select the address and copy it instead.", { duration: 6000 });
    }
  };

  return (
    <Panel
      title={pickup ? "Pickup" : "Deliver to"}
      className={className}
      action={
        !pickup && (
          <Button variant="outline" size="sm" onClick={copyAddress} aria-label="Copy address">
            <Copy aria-hidden />
            Copy
          </Button>
        )
      }
    >
      {pickup ? (
        <p>
          {name} collects from {pickupAt.name}
          <span className="text-muted-foreground block">{pickupAt.address}</span>
        </p>
      ) : (
        <address className="not-italic">
          <span className="block font-bold">{name}</span>
          {addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </address>
      )}
      <p className="text-muted-foreground mt-3 text-sm">{order.shipping_name}</p>
      {order.tracking_number && (
        <p className="text-sm break-all">
          {order.courier} {order.tracking_number}
          {order.tracking_url && (
            <a href={order.tracking_url} target="_blank" rel="noreferrer" className="text-brand block underline">
              Track parcel
            </a>
          )}
        </p>
      )}
    </Panel>
  );
}

type CustomerProps = { order: Tables<"orders">; name: string; number: string; className?: string };

export function CustomerPanel({ order, name, number, className }: CustomerProps) {
  return (
    <Panel title="Customer" className={className}>
      <p className="font-bold">
        {order.customer_id ? (
          <Link to={`/admin/customers/${order.customer_id}`} className="underline underline-offset-4">
            {name}
          </Link>
        ) : (
          name
        )}
      </p>
      <p className="text-muted-foreground text-sm break-all">{String(order.email)}</p>
      <p className="text-muted-foreground text-sm">{order.phone}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href={`mailto:${order.email}?subject=${encodeURIComponent(`Your order ${number}`)}`}>
            <Mail aria-hidden />
            Email
          </a>
        </Button>
        <PhoneButtons phone={order.phone} />
      </div>
    </Panel>
  );
}
