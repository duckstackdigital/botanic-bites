import { useEffect, useId, useState } from "react";
import { useFetcher, useNavigate } from "react-router";
import { toast } from "sonner";
import { Minus, Plus } from "~/components/icons";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { MAX_LINE_QUANTITY } from "~/lib/constants";
import { formatMoney } from "~/lib/format";
import type { StockAlertResult } from "~/routes/store/stock-alert";
import { AddToCartButton } from "./add-to-cart-button";
import { OnChange } from "./on-change";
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
    toast.success(fetcher.data.message, {
      duration: 6000,
      action: { label: "View cart", onClick: () => navigate("/cart") },
    });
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
      <AddToCartButton fetcher={fetcher} className="hidden flex-1 lg:inline-flex" />
    </fetcher.Form>
  );
}

/** Shared by the form and the phone bar, so both know when someone has signed up. */
export function useStockAlert(variantId: string) {
  const fetcher = useFetcher<StockAlertResult>();
  const inputId = useId();
  // Each size has its own list, so an answer only counts for the size it was about.
  const result = fetcher.data?.variantId === variantId ? fetcher.data : undefined;
  return { fetcher, inputId, result };
}

type AlertProps = ReturnType<typeof useStockAlert> & { variantId: string };

export function StockAlertForm({ fetcher, inputId, result, variantId }: AlertProps) {
  if (result?.ok) {
    return (
      <p role="status" className="bg-accent rounded-md p-4">
        {result.message}
      </p>
    );
  }
  return (
    <fetcher.Form method="post" action="/stock-alert">
      <label htmlFor={inputId} className="mb-2 block font-bold">
        Get an email when it's back
      </label>
      <input type="hidden" name="variantId" value={variantId} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={inputId}
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={Boolean(result)}
          aria-describedby={result ? `${inputId}-error` : undefined}
          className="bg-card h-12"
        />
        <SubmitButton fetcher={fetcher} size="lg">
          Email me
        </SubmitButton>
      </div>
      {result && (
        <p id={`${inputId}-error`} role="alert" className="text-destructive mt-2 text-sm">
          {result.message}
        </p>
      )}
    </fetcher.Form>
  );
}

type BarProps = ReturnType<typeof useAddToCart> & { variant: Variant; alert: ReturnType<typeof useStockAlert> };

/** Keeps price and the main action within thumb reach on phones. */
export function MobileBuyBar({ fetcher, formId, variant, alert }: BarProps) {
  return (
    <div className="bg-background sticky bottom-0 z-30 -mx-4 mt-6 flex items-center gap-4 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:hidden">
      <p className="text-lg leading-tight font-bold tabular-nums">
        <OnChange value={variant.price_cents} effect="fade-in-0 duration-150">
          {formatMoney(variant.price_cents)}
        </OnChange>
        {variant.title !== "Default" && (
          <span className="text-muted-foreground block max-w-28 truncate text-sm font-normal">{variant.title}</span>
        )}
      </p>
      {variant.available_units > 0 ? (
        <AddToCartButton fetcher={fetcher} form={formId} className="flex-1" />
      ) : alert.result?.ok ? (
        <p className="text-muted-foreground flex-1 text-sm">We'll email you when it's back.</p>
      ) : (
        <Button
          size="lg"
          variant="outline"
          className="flex-1"
          onClick={() => document.getElementById(alert.inputId)?.focus()}
        >
          Get a restock email
        </Button>
      )}
    </div>
  );
}
