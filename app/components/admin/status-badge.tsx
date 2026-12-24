import type { ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONES: Record<StatusTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-accent text-accent-foreground",
};

export function StatusBadge({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", TONES[tone])}>
      {children}
    </Badge>
  );
}

type OrderState = {
  payment_status: string;
  fulfilment_status: string;
  cancelled_at: string | null;
  shipping_kind: string;
};

/** Cancelled while the shop still holds the customer's money. */
export const refundOwed = (order: Pick<OrderState, "payment_status" | "cancelled_at">) =>
  order.cancelled_at !== null && ["paid", "partially_refunded"].includes(order.payment_status);

function orderLabel(order: OrderState): [StatusTone, string] {
  if (order.cancelled_at) return ["neutral", "Cancelled"];
  if (order.payment_status === "pending") return ["warning", "Awaiting payment"];
  if (order.payment_status === "refunded") return ["neutral", "Refunded"];
  switch (order.fulfilment_status) {
    case "ready_for_pickup":
      return ["info", "Ready for pickup"];
    case "shipped":
      return ["info", "Shipped"];
    case "delivered":
      return ["success", order.shipping_kind === "pickup" ? "Collected" : "Delivered"];
    default:
      return ["warning", "To pack"];
  }
}

/** Where an order stands, as one badge, plus anything about its money that still needs doing. */
export function OrderBadges({ order, hideToPack }: { order: OrderState; hideToPack?: boolean }) {
  const [tone, label] = orderLabel(order);
  return (
    <>
      {!(hideToPack && label === "To pack") && <StatusBadge tone={tone}>{label}</StatusBadge>}
      {refundOwed(order) ? (
        <StatusBadge tone="danger">Refund owed</StatusBadge>
      ) : (
        order.payment_status === "partially_refunded" && <StatusBadge tone="info">Partly refunded</StatusBadge>
      )}
    </>
  );
}
