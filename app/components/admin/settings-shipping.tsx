import { ArrowDown, ArrowUp, Pencil, Plus, Truck } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Label } from "~/components/ui/label";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "~/components/ui/sheet";
import { Switch } from "~/components/ui/switch";
import { PROVINCES } from "~/lib/constants";
import { centsToInput, formatMoney } from "~/lib/format";
import { useResultToast } from "./order-toast";
import { StatusBadge } from "./status-badge";

export type ShippingMethod = {
  id: string;
  name: string;
  description: string;
  kind: string;
  price_cents: number;
  free_over_cents: number | null;
  provinces: string[];
  tracking_url_template: string;
  is_active: boolean;
};

type Result = { ok?: string; error?: string; errors?: Record<string, string> };

function MethodForm({ method, onDone }: { method: ShippingMethod | null; onDone: () => void }) {
  const fetcher = useFetcher<Result>();
  const kindId = useId();
  const errors = fetcher.data?.errors ?? {};
  useResultToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.ok) onDone();
  }, [fetcher.data, onDone]);

  return (
    <fetcher.Form method="post" className="grid gap-4 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <input type="hidden" name="intent" value="method-save" />
      <input type="hidden" name="id" value={method?.id ?? ""} />
      <FormField label="Name" name="name" required defaultValue={method?.name} error={errors.name} />
      <FormField
        label="Description"
        name="description"
        defaultValue={method?.description}
        hint="Shown under the name at checkout."
      />
      <div className="grid gap-1.5">
        <Label htmlFor={kindId}>Type</Label>
        <NativeSelect id={kindId} name="kind" defaultValue={method?.kind ?? "delivery"} className="w-full">
          <NativeSelectOption value="delivery">Delivery</NativeSelectOption>
          <NativeSelectOption value="pickup">Pickup</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Price (R)"
          name="price"
          inputMode="decimal"
          required
          defaultValue={centsToInput(method?.price_cents ?? 0)}
          error={errors.price}
        />
        <FormField
          label="Free over (R)"
          name="free_over"
          inputMode="decimal"
          defaultValue={centsToInput(method?.free_over_cents)}
          error={errors.free_over}
        />
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Provinces</legend>
        <p className="text-muted-foreground mb-1 text-sm">Tick none to offer it everywhere.</p>
        <div className="grid sm:grid-cols-2">
          {PROVINCES.map((province) => (
            <Label key={province} className="flex min-h-11 items-center gap-3 font-normal">
              <Checkbox name="provinces" value={province} defaultChecked={method?.provinces.includes(province)} />
              {province}
            </Label>
          ))}
        </div>
      </fieldset>
      <FormField
        label="Tracking link template"
        name="tracking_url_template"
        type="url"
        defaultValue={method?.tracking_url_template}
        hint="Put {number} where the tracking number goes."
        error={errors.tracking_url_template}
      />
      <SubmitButton fetcher={fetcher} size="lg">
        Save method
      </SubmitButton>
    </fetcher.Form>
  );
}

export function ShippingMethods({ methods, readOnly }: { methods: ShippingMethod[]; readOnly: boolean }) {
  // undefined = closed, null = adding a new one.
  const [editing, setEditing] = useState<ShippingMethod | null | undefined>(undefined);
  const fetcher = useFetcher<Result>();
  useResultToast(fetcher.data);
  const busy = fetcher.state !== "idle";
  const [close] = useState(() => () => setEditing(undefined));

  return (
    <section aria-labelledby="methods-heading">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="methods-heading" className="text-lg font-medium">
          Shipping methods
        </h2>
        {!readOnly && (
          <Button variant="outline" onClick={() => setEditing(null)}>
            <Plus aria-hidden />
            Add method
          </Button>
        )}
      </div>

      {methods.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <Truck className="text-muted-foreground size-8" strokeWidth={1.25} aria-hidden />
            <EmptyTitle>No shipping methods</EmptyTitle>
            <EmptyDescription>Customers cannot check out until you add one.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="bg-card divide-y rounded-lg border">
          {methods.map((method, index) => (
            <li key={method.id} className="grid gap-2 p-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-bold">
                  {method.name}
                  {!method.is_active && <StatusBadge tone="neutral">Off</StatusBadge>}
                </p>
                <p className="text-muted-foreground text-sm">
                  {method.kind === "pickup" ? "Pickup" : "Delivery"},{" "}
                  {method.price_cents ? formatMoney(method.price_cents) : "free"}
                  {method.free_over_cents !== null && `, free over ${formatMoney(method.free_over_cents)}`}.{" "}
                  {method.provinces.length ? method.provinces.join(", ") : "All provinces"}
                </p>
              </div>
              {!readOnly && (
                <div className="flex flex-wrap items-center gap-2">
                  <Label className="mr-auto flex min-h-11 items-center gap-2">
                    <Switch
                      checked={method.is_active}
                      disabled={busy}
                      onCheckedChange={(active) =>
                        fetcher.submit(
                          { intent: "method-toggle", id: method.id, active: String(active) },
                          { method: "post" },
                        )
                      }
                    />
                    Offer at checkout
                  </Label>
                  {([-1, 1] as const).map((direction) => (
                    <Button
                      key={direction}
                      variant="outline"
                      size="icon"
                      aria-label={`Move ${method.name} ${direction < 0 ? "up" : "down"}`}
                      disabled={busy || !methods[index + direction]}
                      onClick={() =>
                        fetcher.submit({ intent: "method-move", id: method.id, direction }, { method: "post" })
                      }
                    >
                      {direction < 0 ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
                    </Button>
                  ))}
                  <Button variant="outline" onClick={() => setEditing(method)}>
                    <Pencil aria-hidden />
                    Edit
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== undefined} onOpenChange={(open) => !open && close()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing ? `Edit ${editing.name}` : "Add shipping method"}</SheetTitle>
            <SheetDescription>What customers can choose at checkout.</SheetDescription>
          </SheetHeader>
          <MethodForm key={editing?.id ?? "new"} method={editing ?? null} onDone={close} />
        </SheetContent>
      </Sheet>
    </section>
  );
}
