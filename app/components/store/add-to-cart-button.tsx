import { useEffect, useState } from "react";
import type { useAddToCart } from "~/components/store/buy-box";
import { SubmitButton } from "~/components/submit-button";
import { Trap } from "./trap";

const SHOW_MS = 1600;

type Props = Omit<React.ComponentProps<typeof SubmitButton>, "fetcher" | "children"> &
  Pick<ReturnType<typeof useAddToCart>, "fetcher">;

/** Says "Added" where the thumb already is, while the trap from the logo snaps shut. */
export function AddToCartButton({ fetcher, className, ...props }: Props) {
  const [added, setAdded] = useState(false);
  // Waits for the whole round trip, so the trap shuts as the cart count goes up.
  const result = fetcher.state === "idle" ? fetcher.data : undefined;

  useEffect(() => {
    setAdded(Boolean(result?.ok));
    if (!result?.ok) return;
    const reset = setTimeout(() => setAdded(false), SHOW_MS);
    return () => clearTimeout(reset);
  }, [result]);

  return (
    <SubmitButton fetcher={fetcher} size="lg" className={className} {...props}>
      {added && result ? (
        <>
          <Trap state="snap" className="size-8" /> Added
        </>
      ) : (
        "Add to cart"
      )}
    </SubmitButton>
  );
}
