export type OrderStage = { title: string; body: string; tone: "waiting" | "active" | "done" | "stopped" };

type OrderState = {
  payment_status: string;
  fulfilment_status: string;
  shipping_kind: string;
  cancelled_at: string | null;
};

/** What a customer needs to know about their order right now, in plain words. */
export function orderStage(order: OrderState): OrderStage {
  const pickup = order.shipping_kind === "pickup";
  if (order.cancelled_at && order.payment_status === "pending")
    return {
      title: "Order not completed",
      body: "We didn't receive a payment, so we released the plants. If you did pay, contact us with your order number.",
      tone: "stopped",
    };
  if (order.cancelled_at) return { title: "Cancelled", body: "This order was cancelled.", tone: "stopped" };
  if (order.payment_status === "pending")
    return {
      title: "Waiting for payment",
      body: "We'll start packing as soon as your payment clears.",
      tone: "waiting",
    };
  if (order.payment_status === "refunded")
    return { title: "Refunded", body: "This order has been refunded.", tone: "stopped" };
  switch (order.fulfilment_status) {
    case "shipped":
      return { title: "On its way", body: "Your plants have left the nursery.", tone: "active" };
    case "ready_for_pickup":
      return { title: "Ready to collect", body: "Bring your order number when you come by.", tone: "active" };
    case "delivered":
      return { title: pickup ? "Collected" : "Delivered", body: "We hope they settle in well.", tone: "done" };
    default:
      return {
        title: "Being packed",
        body: pickup
          ? "We'll email you when it's ready to collect."
          : "We'll email you a tracking number when it ships.",
        tone: "active",
      };
  }
}
