import { Banknote, Check, PackageCheck, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import type { FetcherWithComponents } from "react-router";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { centsToInput, formatMoney } from "~/lib/format";
import type { ActionResult } from "./order-toast";

export type ActionableOrder = {
  payment_status: string;
  fulfilment_status: string;
  cancelled_at: string | null;
  shipping_kind: string;
  total_cents: number;
  refunded_cents: number;
  courier: string;
  tracking_number: string;
  tracking_url: string;
};

type Panel = "ship" | "paid" | "cancel" | "refund" | null;

function Toggle({ name, label }: { name: string; label: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <Label htmlFor={name}>{label}</Label>
      <Switch id={name} name={name} defaultChecked />
    </div>
  );
}

type PanelProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  intent: string;
  submit: string;
  destructive?: boolean;
  fetcher: FetcherWithComponents<ActionResult>;
  children: React.ReactNode;
};

function ActionPanel({ open, onClose, fetcher, children, ...props }: PanelProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent className="max-h-[90svh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>{props.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <fetcher.Form method="post" className="grid gap-4">
          <input type="hidden" name="intent" value={props.intent} />
          {children}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Back</AlertDialogCancel>
            <SubmitButton fetcher={fetcher} variant={props.destructive ? "destructive" : "default"}>
              {props.submit}
            </SubmitButton>
          </AlertDialogFooter>
        </fetcher.Form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The next step for an order (kept within thumb reach) plus the less common ones. */
export function OrderActions({
  order,
  fetcher,
}: {
  order: ActionableOrder;
  fetcher: FetcherWithComponents<ActionResult>;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);
  const result = fetcher.data;
  useEffect(() => {
    if (result?.ok) setPanel(null);
  }, [result]);

  const unpaid = order.payment_status === "pending";
  const open = !order.cancelled_at;
  const fulfilment = order.fulfilment_status;
  const pickup = order.shipping_kind === "pickup";
  const refundable = order.total_cents - order.refunded_cents;
  const canRefund = !unpaid && refundable > 0;
  const canCancel = open && (fulfilment === "unfulfilled" || fulfilment === "ready_for_pickup");

  const post = (intent: string) => fetcher.submit({ intent }, { method: "post" });
  const busy = fetcher.state !== "idle";

  let primary: React.ReactNode = null;
  if (open && unpaid) {
    primary = (
      <Button size="lg" onClick={() => setPanel("paid")}>
        <Banknote aria-hidden />
        Mark as paid
      </Button>
    );
  } else if (open && fulfilment === "unfulfilled" && order.payment_status !== "refunded") {
    primary = pickup ? (
      <Button size="lg" disabled={busy} onClick={() => post("ready")}>
        <PackageCheck aria-hidden />
        Ready for pickup
      </Button>
    ) : (
      <Button size="lg" onClick={() => setPanel("ship")}>
        <Truck aria-hidden />
        Mark as shipped
      </Button>
    );
  } else if (open && (fulfilment === "shipped" || fulfilment === "ready_for_pickup")) {
    primary = (
      <Button size="lg" disabled={busy} onClick={() => post("delivered")}>
        <Check aria-hidden />
        {pickup ? "Mark as collected" : "Mark as delivered"}
      </Button>
    );
  }

  return (
    <>
      {primary && (
        <div className="bg-background/95 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 grid border-t px-4 py-3 sm:-mx-6 sm:px-6 md:static md:mx-0 md:flex md:justify-end md:border-0 md:bg-transparent md:p-0 print:hidden">
          {primary}
        </div>
      )}
      <div className="flex flex-wrap gap-2 md:justify-end print:hidden">
        {open && !unpaid && fulfilment !== "unfulfilled" && (
          <Button variant="outline" disabled={busy} onClick={() => post("unfulfil")}>
            Move back to unfulfilled
          </Button>
        )}
        {canRefund && (
          <Button variant="outline" onClick={() => setPanel("refund")}>
            Record refund
          </Button>
        )}
        {canCancel && (
          <Button variant="ghost" className="text-destructive" onClick={() => setPanel("cancel")}>
            Cancel order
          </Button>
        )}
      </div>

      <ActionPanel
        open={panel === "ship"}
        onClose={close}
        fetcher={fetcher}
        intent="ship"
        title="Mark as shipped"
        description="The customer gets an email with the tracking details."
        submit="Mark as shipped"
      >
        <FormField label="Courier" name="courier" defaultValue={order.courier} />
        <FormField
          label="Tracking number"
          name="tracking_number"
          defaultValue={order.tracking_number}
          autoCapitalize="characters"
          autoComplete="off"
        />
        <FormField
          label="Tracking link"
          name="tracking_url"
          type="url"
          defaultValue={order.tracking_url}
          hint="Leave empty to build it from the shipping method."
        />
      </ActionPanel>

      <ActionPanel
        open={panel === "paid"}
        onClose={close}
        fetcher={fetcher}
        intent="paid"
        title={`Mark ${formatMoney(order.total_cents)} as paid?`}
        description="Only do this once the money is in your account. Stock is taken off and the customer gets a confirmation email."
        submit="Mark as paid"
      >
        <FormField label="Payment reference" name="reference" required placeholder="EFT reference or receipt number" />
      </ActionPanel>

      <ActionPanel
        open={panel === "cancel"}
        onClose={close}
        fetcher={fetcher}
        intent="cancel"
        title="Cancel this order?"
        description={
          unpaid
            ? "This cannot be undone."
            : "This cannot be undone. It does not send money back: refund in the Payfast dashboard and record it here."
        }
        submit="Cancel order"
        destructive
      >
        <FormField label="Reason" name="reason" />
        <Toggle name="restock" label="Put items back into stock" />
        <Toggle name="notify" label="Email the customer" />
      </ActionPanel>

      <ActionPanel
        open={panel === "refund"}
        onClose={close}
        fetcher={fetcher}
        intent="refund"
        title="Record a refund"
        description="This does not move any money. Refund the customer in your Payfast dashboard (or by EFT), then record it here. They get an email."
        submit="Record refund"
        destructive
      >
        <FormField
          label={`Amount in rand, up to ${formatMoney(refundable)}`}
          name="amount"
          inputMode="decimal"
          required
          defaultValue={centsToInput(refundable)}
        />
        <FormField label="Reason" name="reason" />
        <Toggle name="restock" label="Put all items back into stock" />
      </ActionPanel>
    </>
  );
}
