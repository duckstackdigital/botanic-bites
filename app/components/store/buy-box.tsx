import { Minus, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useFetcher, useNavigate } from "react-router";
import { toast } from "sonner";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { MAX_LINE_QUANTITY } from "~/lib/constants";
import { formatMoney } from "~/lib/format";
import type { StockAlertResult } from "~/routes/store/stock-alert";
import type { Variant } from "./variants";

type CartResult = { ok: boolean; message: string; count: number };

/** Quantity and add to cart. The phone action bar submits this form from outside it. */
export function useAddToCart() {
  const fetcher = useFetcher<CartResult>();
  const navigate = useNavigate();
  const formId = useId();

  useEffect(() => {
    if (!fetcher.data) return;
    if (!fetcher.data.ok) {
      toast.error(fetcher.data.message);
      return;
    }
    toast.success(fetcher.data.message, { action: { label: "View cart", onClick: () => navigate("/cart") } });
  }, [fetcher.data, navigate]);

  return { fetcher, formId };
}

type AddProps = ReturnType<typeof useAddToCart> & { variant: Variant };

export function AddToCartForm({ fetcher, formId, variant }: AddProps) {
  const max = Math.min(variant.available_units, MAX_LINE_QUANTITY);
  const [quantity, setQuantity] = useState(1);
  const inputId = `${formId}-quantity`;
  const set = (value: number) => setQuantity(Math.max(1, Math.min(max, Math.trunc(value) || 1)));

  return (
    <fetcher.Form id={formId} method="post" action="/cart" className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="intent" value="add" />
      <input type="hidden" name="variantId" value={variant.id} />
      <div>
        <label htmlFor={inputId} className="mb-2 block font-bold">
          Quantity
        </label>
        <div className="border-input bg-card flex items-center rounded-md border">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            onClick={() => set(quantity - 1)}
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
          >
            <Minus />
          </Button>
          <input
            id={inputId}
            type="number"
            name="quantity"
            inputMode="numeric"
            min={1}
            max={max}
            value={quantity}
            onChange={(event) => set(Number(event.target.value))}
            className="h-11 w-12 [appearance:textfield] bg-transparent text-center tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            onClick={() => set(quantity + 1)}
            disabled={quantity >= max}
            aria-label="Increase quantity"
          >
            <Plus />
          </Button>
        </div>
      </div>
      <SubmitButton fetcher={fetcher} size="lg" className="hidden flex-1 lg:inline-flex">
        Add to cart
      </SubmitButton>
    </fetcher.Form>
  );
}

export function StockAlertForm({ id, variantId }: { id: string; variantId: string }) {
  const fetcher = useFetcher<StockAlertResult>();
  if (fetcher.data?.ok) {
    return (
      <p id={id} role="status" className="bg-accent rounded-md p-4">
        {fetcher.data.message}
      </p>
    );
  }
  return (
    <fetcher.Form id={id} method="post" action="/stock-alert" className="scroll-mt-24">
      <p className="mb-2 font-bold">Sold out</p>
      <input type="hidden" name="variantId" value={variantId} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email address"
          className="bg-card h-12"
        />
        <SubmitButton fetcher={fetcher} size="lg">
          Email me when it's back
        </SubmitButton>
      </div>
      {fetcher.data && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {fetcher.data.message}
        </p>
      )}
    </fetcher.Form>
  );
}

type BarProps = ReturnType<typeof useAddToCart> & { variant: Variant; alertFormId: string };

/** Keeps price and the main action within thumb reach on phones. */
export function MobileBuyBar({ fetcher, formId, variant, alertFormId }: BarProps) {
  return (
    <div className="bg-background sticky bottom-0 z-30 -mx-4 mt-6 flex items-center gap-4 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:hidden">
      <p className="text-lg font-bold tabular-nums">{formatMoney(variant.price_cents)}</p>
      {variant.available_units > 0 ? (
        <SubmitButton fetcher={fetcher} form={formId} size="lg" className="flex-1">
          Add to cart
        </SubmitButton>
      ) : (
        <Button asChild size="lg" variant="outline" className="flex-1">
          <a href={`#${alertFormId}`}>Email me when it's back</a>
        </Button>
      )}
    </div>
  );
}
