import { QuoteLines } from "~/components/checkout/quote-lines";
import { Totals } from "~/components/checkout/totals";
import { Button } from "~/components/ui/button";
import type { PublicSettings } from "~/lib/settings.server";

/** Columns both order pages load. */
export const ORDER_DETAIL_COLUMNS =
  "id, number, created_at, payment_status, fulfilment_status, cancelled_at, email, first_name, last_name, phone, shipping_address, shipping_name, shipping_kind, subtotal_cents, discount_cents, discount_label, shipping_cents, total_cents, refunded_cents, courier, tracking_number, tracking_url, customer_note, access_token, order_items(id, title, variant_title, image_path, quantity, unit_price_cents, total_cents)";

export type OrderDetailsData = {
  first_name: string;
  last_name: string;
  phone: string;
  shipping_address: unknown;
  shipping_name: string;
  shipping_kind: string;
  subtotal_cents: number;
  discount_cents: number;
  discount_label: string | null;
  shipping_cents: number;
  total_cents: number;
  refunded_cents: number;
  courier: string;
  tracking_number: string;
  tracking_url: string;
  order_items: {
    id: string;
    title: string;
    variant_title: string;
    image_path: string | null;
    quantity: number;
    unit_price_cents: number;
    total_cents: number;
  }[];
};

type Address = { line1: string; line2?: string; suburb?: string; city: string; province: string; postal_code: string };

export function OrderDetails({ order, settings }: { order: OrderDetailsData; settings: PublicSettings }) {
  const address = order.shipping_address as Address | null;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:gap-14">
      <div className="grid content-start gap-6">
        <QuoteLines
          lines={order.order_items.map((item) => ({
            key: item.id,
            title: item.title,
            variantTitle: item.variant_title,
            imagePath: item.image_path,
            quantity: item.quantity,
            subtotalCents: item.unit_price_cents * item.quantity,
            totalCents: item.total_cents,
          }))}
        />
        <Totals
          subtotalCents={order.subtotal_cents}
          discountCents={order.discount_cents}
          discountLabel={order.discount_label}
          shippingCents={order.shipping_cents}
          shippingLabel={order.shipping_name}
          totalCents={order.total_cents}
          refundedCents={order.refunded_cents}
        />
      </div>
      <div className="grid content-start gap-6 text-sm">
        {order.tracking_number && (
          <section>
            <h2 className="font-sans font-bold">Tracking</h2>
            <p className="mt-1 break-all">
              {order.courier || order.shipping_name}: {order.tracking_number}
            </p>
            {order.tracking_url && (
              <Button asChild className="mt-3 w-full sm:w-auto">
                <a href={order.tracking_url} target="_blank" rel="noreferrer">
                  Track your parcel
                </a>
              </Button>
            )}
          </section>
        )}
        <section>
          <h2 className="font-sans font-bold">{order.shipping_kind === "pickup" ? "Collect from" : "Delivering to"}</h2>
          <address className="text-muted-foreground mt-1 not-italic">
            {order.shipping_kind === "pickup" ? (
              <>
                {settings.pickup_name}
                <br />
                {settings.pickup_address}
                <br />
                {settings.pickup_hours}
              </>
            ) : (
              <>
                {order.first_name} {order.last_name}
                {address &&
                  [
                    address.line1,
                    address.line2,
                    address.suburb,
                    address.city,
                    `${address.province}, ${address.postal_code}`,
                  ]
                    .filter(Boolean)
                    .map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                {order.phone}
              </>
            )}
          </address>
        </section>
      </div>
    </div>
  );
}
