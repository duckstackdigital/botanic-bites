import { type FetcherWithComponents, Link } from "react-router";
import { Banknote, Check, PackageCheck, Truck } from "~/components/icons";
import { Button } from "~/components/ui/button";
import type { OrderResult } from "~/lib/admin-orders.server";
import type { Tables } from "~/lib/database.types";
import { cn } from "~/lib/utils";
import { refundOwed } from "./status-badge";

export type OrderPanel = "ship" | "tracking" | "ready" | "paid" | "cancel" | "refund" | null;

type Props = {
  order: Tables<"orders">;
  fetcher: FetcherWithComponents<OrderResult>;
  open: (panel: OrderPanel) => void;
};

type StepProps = Pick<Props, "order" | "open"> & {
  sent?: OrderResult["sent"];
  next: { id: string; number: string } | null;
  className?: string;
};

/**
 * The next thing to do, pinned within thumb reach on phones. Once an order has
 * just been sent, the same place says so and leads to the next parcel.
 */
export function NextStep({ order, open, sent, next, className }: StepProps) {
  const pickup = order.shipping_kind === "pickup";
  const status = order.fulfilment_status;
  const live = !order.cancelled_at;

  if (live && sent && status === (sent.intent === "ship" ? "shipped" : "ready_for_pickup")) {
    return (
      <div className={cn("bg-background py-3 md:py-0 print:hidden", className)}>
        <div
          role="status"
          className="bg-accent text-accent-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 flex flex-wrap items-center gap-3 rounded-lg p-4 motion-safe:duration-200"
        >
          <PackageCheck
            className="motion-safe:animate-in motion-safe:zoom-in-50 size-6 shrink-0 motion-safe:duration-200"
            aria-hidden
          />
          <p className="min-w-0 flex-1">
            <strong className="block">{sent.intent === "ship" ? "Shipped" : "Ready for pickup"}</strong>
            {sent.emailed && (
              <span className="text-sm">{order.first_name || "The customer"} is getting an email now.</span>
            )}
          </p>
          {next ? (
            <Button asChild variant="outline">
              <Link to={`/admin/orders/${next.id}`}>Next: {next.number}</Link>
            </Button>
          ) : (
            <span className="text-sm">All packed</span>
          )}
        </div>
      </div>
    );
  }

  const unpaid = order.payment_status === "pending";
  if (!live || !(unpaid || (status === "unfulfilled" && order.payment_status !== "refunded"))) return null;
  const [panel, label, Icon] = unpaid
    ? (["paid", "Mark as paid", Banknote] as const)
    : pickup
      ? (["ready", "Ready for pickup", PackageCheck] as const)
      : (["ship", "Mark as shipped", Truck] as const);
  return (
    <div
      className={cn(
        "bg-background/95 -mx-4 grid border-t px-4 py-3 sm:-mx-6 sm:px-6 md:mx-0 md:flex md:justify-end md:border-0 md:bg-transparent md:p-0 print:hidden",
        className,
      )}
    >
      <Button size="lg" onClick={() => open(panel)}>
        <Icon aria-hidden />
        {label}
      </Button>
    </div>
  );
}

/** The less common steps, including the ways back. */
export function QuietActions({ order, fetcher, open, className }: Props & { className?: string }) {
  const unpaid = order.payment_status === "pending";
  const live = !order.cancelled_at && !unpaid;
  const status = order.fulfilment_status;
  const pickup = order.shipping_kind === "pickup";
  const busy = fetcher.state !== "idle";
  // When a refund is owed, the alert at the top has the button.
  const canRefund = !unpaid && order.total_cents > order.refunded_cents && !refundOwed(order);
  const canCancel = !order.cancelled_at && (status === "unfulfilled" || status === "ready_for_pickup");

  const step = (intent: string, label: string, icon?: boolean) => (
    <Button variant="outline" disabled={busy} onClick={() => fetcher.submit({ intent }, { method: "post" })}>
      {icon && <Check aria-hidden />}
      {label}
    </Button>
  );

  return (
    <div className={cn("flex flex-wrap gap-2 empty:hidden md:justify-end print:hidden", className)}>
      {live && status === "shipped" && (
        <>
          {step("delivered", "Mark as delivered", true)}
          <Button variant="outline" onClick={() => open("tracking")}>
            Edit tracking
          </Button>
        </>
      )}
      {live && status === "ready_for_pickup" && step("collected", "Mark as collected", true)}
      {live && (status === "shipped" || status === "ready_for_pickup") && step("unfulfil", "Move back to To pack")}
      {live && status === "delivered" && !pickup && step("undelivered", "Not delivered yet")}
      {live && status === "delivered" && pickup && step("uncollected", "Not collected yet")}
      {canRefund && (
        <Button variant="outline" onClick={() => open("refund")}>
          Record refund
        </Button>
      )}
      {canCancel && (
        <Button variant="ghost" className="text-destructive" onClick={() => open("cancel")}>
          Cancel order
        </Button>
      )}
    </div>
  );
}
