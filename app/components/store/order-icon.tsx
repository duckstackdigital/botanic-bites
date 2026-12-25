import { SpotIcon, type SpotName } from "~/components/spot-icon";
import type { orderStage } from "~/lib/orders";

type Order = Parameters<typeof orderStage>[0];

/** Follows the same order of checks as orderStage, so the drawing always matches the heading. */
function iconFor(order: Order): SpotName {
  if (order.cancelled_at) return "cancel";
  if (order.payment_status === "pending") return "clock";
  if (order.payment_status === "refunded") return "refund";
  if (order.fulfilment_status === "shipped") return "truck";
  if (order.fulfilment_status === "ready_for_pickup") return "store";
  if (order.fulfilment_status === "delivered") return "check";
  return "parcel";
}

export function OrderIcon({ order, className }: { order: Order; className?: string }) {
  return <SpotIcon name={iconFor(order)} className={className} />;
}
