import { useState } from "react";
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
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import type { OrderResult } from "~/lib/admin-orders.server";
import type { Tables } from "~/lib/database.types";
import { centsToInput, formatMoney, parseMoney } from "~/lib/format";
import type { OrderPanel } from "./order-actions";

function Toggle({ name, label, hint, defaultChecked }: ToggleProps) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <Label htmlFor={name} className="grid gap-0.5">
        {label}
        {hint && <span className="text-muted-foreground font-normal">{hint}</span>}
      </Label>
      <Switch id={name} name={name} defaultChecked={defaultChecked} />
    </div>
  );
}

type ToggleProps = { name: string; label: string; hint?: string; defaultChecked?: boolean };

/** Number and link. A link belongs to one number, so changing the number clears it. */
function TrackingFields({ order }: { order: Tables<"orders"> }) {
  const [number, setNumber] = useState(order.tracking_number);
  const [url, setUrl] = useState(order.tracking_url);
  return (
    <>
      <FormField label="Courier" name="courier" defaultValue={order.courier} />
      <FormField
        label="Tracking number"
        name="tracking_number"
        value={number}
        onChange={(event) => {
          setNumber(event.target.value);
          setUrl(event.target.value.trim() === order.tracking_number ? order.tracking_url : "");
        }}
        autoCapitalize="characters"
        autoComplete="off"
      />
      <FormField
        label="Tracking link"
        name="tracking_url"
        type="url"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        hint="Leave empty to build it from the shipping method."
      />
    </>
  );
}

/** Restocking is all or nothing, so it is only offered for a refund of everything. */
function RefundFields({ refundable }: { refundable: number }) {
  const [amount, setAmount] = useState(centsToInput(refundable));
  return (
    <>
      <FormField
        label={`Amount in rand, up to ${formatMoney(refundable)}`}
        name="amount"
        inputMode="decimal"
        required
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <FormField label="Reason" name="reason" />
      {parseMoney(amount) === refundable && (
        <Toggle
          name="restock"
          label="Put all the plants back into stock"
          hint="Only if you still have every plant and it can be sold again."
        />
      )}
    </>
  );
}

type Spec = { title: string; description: string; submit: string; destructive?: boolean; fields?: React.ReactNode };

function spec(panel: Exclude<OrderPanel, null>, order: Tables<"orders">, readyEmailed: boolean): Spec {
  const customer = order.first_name || "The customer";
  switch (panel) {
    case "ship":
      return {
        title: "Mark as shipped",
        description: "The customer gets an email with the tracking details.",
        submit: "Mark as shipped",
        fields: <TrackingFields order={order} />,
      };
    case "tracking":
      return {
        title: "Edit tracking",
        description: "The customer gets a new email if the number changes.",
        submit: "Save tracking",
        fields: <TrackingFields order={order} />,
      };
    case "ready":
      return {
        title: "Ready for pickup?",
        description: readyEmailed
          ? `${customer} has already had the pickup email, so no new one goes out.`
          : `${customer} gets an email with the pickup address and hours.`,
        submit: "Mark as ready",
      };
    case "paid":
      return {
        title: `Mark ${formatMoney(order.total_cents)} as paid?`,
        description:
          "Only do this once the money is in your account. Stock is taken off and the customer gets a confirmation email.",
        submit: "Mark as paid",
        fields: (
          <FormField
            label="Payment reference"
            name="reference"
            required
            placeholder="EFT reference or receipt number"
          />
        ),
      };
    case "cancel":
      return {
        title: "Cancel this order?",
        description:
          order.payment_status === "pending"
            ? "This cannot be undone."
            : "This cannot be undone. It does not send money back: refund in the Payfast dashboard and record it here.",
        submit: "Cancel order",
        destructive: true,
        fields: (
          <>
            <FormField label="Reason" name="reason" />
            <Toggle name="restock" label="Put items back into stock" defaultChecked />
            <Toggle name="notify" label="Email the customer" defaultChecked />
          </>
        ),
      };
    case "refund":
      return {
        title: "Record a refund",
        description:
          "This does not move any money. Refund the customer in your Payfast dashboard (or by EFT), then record it here. They get an email.",
        submit: "Record refund",
        destructive: true,
        fields: <RefundFields refundable={order.total_cents - order.refunded_cents} />,
      };
  }
}

type Props = {
  panel: OrderPanel;
  order: Tables<"orders">;
  /** The pickup email goes out once, so the question must not promise a second one. */
  readyEmailed: boolean;
  fetcher: FetcherWithComponents<OrderResult>;
  onClose: () => void;
};

export function OrderDialog({ panel, order, readyEmailed, fetcher, onClose }: Props) {
  if (!panel) return null;
  const { title, description, submit, destructive, fields } = spec(panel, order, readyEmailed);
  return (
    <AlertDialog open onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent className="max-h-[90svh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <fetcher.Form method="post" className="grid gap-4">
          <input type="hidden" name="intent" value={panel} />
          {fields}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Go back</AlertDialogCancel>
            <SubmitButton fetcher={fetcher} variant={destructive ? "destructive" : "default"}>
              {submit}
            </SubmitButton>
          </AlertDialogFooter>
        </fetcher.Form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
