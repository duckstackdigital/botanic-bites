import { ShoppingBag, X } from "lucide-react";
import { data, Link, useFetcher } from "react-router";
import { z } from "zod";
import { Totals } from "~/components/checkout/totals";
import { QuantityStepper } from "~/components/store/quantity-stepper";
import { StoredImage } from "~/components/stored-image";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Input } from "~/components/ui/input";
import { discountErrorMessage, issueMessage, type Quote, type QuoteLine } from "~/lib/cart";
import {
  addToCart,
  cartCookieHeader,
  findOrCreateCart,
  getQuote,
  readCartId,
  setLineQuantity,
} from "~/lib/cart.server";
import { MAX_LINE_QUANTITY } from "~/lib/constants";
import { cloudflareContext } from "~/lib/context.server";
import { formatMoney, pluralise } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/cart";

export type CartActionResult = { ok: boolean; message: string; count: number };

export const meta: Route.MetaFunction = () => [
  { title: "Your cart | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export async function loader({ request, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const cartId = await readCartId(request, env);
  if (!cartId) return { quote: null, code: null };
  const db = createServiceClient(env);
  const [quote, cart] = await Promise.all([
    getQuote(db, cartId),
    db.from("carts").select("discount_code").eq("id", cartId).maybeSingle(),
  ]);
  return { quote, code: (cart.data?.discount_code as string | null) ?? null };
}

const actionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("add"),
    variantId: z.uuid(),
    quantity: z.coerce.number().int().min(1).max(MAX_LINE_QUANTITY).default(1),
  }),
  z.object({
    intent: z.literal("update"),
    variantId: z.uuid(),
    quantity: z.coerce.number().int().min(0).max(MAX_LINE_QUANTITY),
  }),
  z.object({ intent: z.literal("apply-code"), code: z.string().trim().min(1, "Enter a code").max(40) }),
  z.object({ intent: z.literal("remove-code") }),
]);

export async function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const form = parseForm(actionSchema, await request.formData());
  if (!form.ok) {
    return data({ ok: false, message: "That didn't work. Refresh the page and try again.", count: 0 }, { status: 400 });
  }
  const db = createServiceClient(env);
  const cartId = await findOrCreateCart(db, request, env);
  let result = { ok: true, message: "" };

  switch (form.data.intent) {
    case "add": {
      const { added, inCart } = await addToCart(db, cartId, form.data.variantId, form.data.quantity);
      if (added === 0)
        result = {
          ok: false,
          message:
            inCart > 0 ? "You already have all of our stock in your cart." : "Sorry, this one has just sold out.",
        };
      else if (added < form.data.quantity) result.message = `Added ${added}. That is all we have left.`;
      else result.message = "Added to your cart";
      break;
    }
    case "update":
      await setLineQuantity(db, cartId, form.data.variantId, form.data.quantity);
      break;
    case "apply-code": {
      await db.from("carts").update({ discount_code: form.data.code.toUpperCase() }).eq("id", cartId);
      const quote = await getQuote(db, cartId);
      if (quote?.discount_error) {
        result = { ok: false, message: discountErrorMessage(quote.discount_error) };
        // Keep a code that only needs more in the cart; drop one that can never work.
        if (!["min_subtotal", "min_quantity", "no_eligible_items"].includes(quote.discount_error.code)) {
          await db.from("carts").update({ discount_code: null }).eq("id", cartId);
        }
      }
      break;
    }
    case "remove-code":
      await db.from("carts").update({ discount_code: null }).eq("id", cartId);
      break;
  }

  const { data: items } = await db.from("cart_items").select("quantity").eq("cart_id", cartId);
  const count = (items ?? []).reduce((sum, item) => sum + item.quantity, 0);
  return data({ ...result, count } satisfies CartActionResult, {
    headers: { "Set-Cookie": await cartCookieHeader(env, cartId) },
  });
}

export default function CartPage({ loaderData }: Route.ComponentProps) {
  const { quote, code } = loaderData;
  if (!quote || quote.lines.length === 0) {
    return (
      <div className="container-page py-16">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShoppingBag />
            </EmptyMedia>
            <EmptyTitle>
              <h1>Your cart is empty</h1>
            </EmptyTitle>
            <EmptyDescription>Not sure where to begin? Venus flytraps are a good first plant.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild size="lg">
              <Link to="/collections/shop-all">Shop all plants</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    );
  }
  const blocked = quote.issues.length > 0;
  return (
    <div className="container-page pt-8 pb-28 lg:pt-12 lg:pb-0">
      <h1 className="text-3xl font-medium">Your cart</h1>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <ul className="divide-y border-y">
          {quote.lines.map((line) => (
            <CartLine key={line.variant_id} line={line} quote={quote} />
          ))}
        </ul>
        <aside className="grid content-start gap-6">
          <DiscountCode quote={quote} code={code} />
          <Totals
            subtotalCents={quote.subtotal_cents}
            discountCents={quote.discount_cents}
            discountLabel={quote.discount?.code ?? quote.discount?.title}
            shippingCents={quote.discount?.kind === "free_shipping" ? 0 : null}
            totalCents={quote.total_cents}
          />
          <div className="bg-background fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:p-0">
            <p className="lg:hidden">
              <span className="text-muted-foreground block text-sm">{pluralise(quote.item_count, "item")}</span>
              <span className="text-lg font-bold tabular-nums">{formatMoney(quote.total_cents)}</span>
            </p>
            {blocked ? (
              <Button size="lg" className="flex-1" disabled>
                Check out
              </Button>
            ) : (
              <Button asChild size="lg" className="flex-1">
                <Link to="/checkout" prefetch="render">
                  Check out
                </Link>
              </Button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function CartLine({ line, quote }: { line: QuoteLine; quote: Quote }) {
  const fetcher = useFetcher<CartActionResult>();
  const issue = quote.issues.find((item) => item.variant_id === line.variant_id);
  const pending = fetcher.formData?.get("quantity");
  const quantity = pending == null ? line.quantity : Number(pending);
  const update = (next: number) =>
    fetcher.submit(
      { intent: "update", variantId: line.variant_id, quantity: next },
      { method: "post", action: "/cart" },
    );
  if (quantity === 0) return null;
  const href = `/products/${line.handle}?variant=${line.variant_id}`;
  return (
    <li className="flex gap-4 py-5" aria-busy={fetcher.state !== "idle"}>
      <Link to={href} tabIndex={-1} aria-hidden className="shrink-0">
        <StoredImage path={line.image_path} alt="" sizes="7rem" className="h-28 w-22 rounded-md sm:h-32 sm:w-26" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link to={href} className="leading-snug underline-offset-4 hover:underline">
              {line.title}
            </Link>
            {line.variant_title && <p className="text-muted-foreground mt-0.5 text-sm">{line.variant_title}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="-mt-2 -mr-2 size-11 shrink-0"
            onClick={() => update(0)}
            aria-label={`Remove ${line.title}`}
          >
            <X />
          </Button>
        </div>
        {issue && (
          <p role="alert" className="text-destructive mt-1 text-sm">
            {issueMessage(issue)}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <QuantityStepper
            value={quantity}
            max={Math.min(line.available, MAX_LINE_QUANTITY)}
            onChange={update}
            label={line.title}
          />
          <p className="text-right tabular-nums">
            {line.discount_cents > 0 && (
              <s className="text-muted-foreground block text-sm">{formatMoney(line.subtotal_cents)}</s>
            )}
            <span className="font-bold">{formatMoney(line.total_cents)}</span>
          </p>
        </div>
      </div>
    </li>
  );
}

function DiscountCode({ quote, code }: { quote: Quote; code: string | null }) {
  const fetcher = useFetcher<CartActionResult>();
  if (code && quote.discount?.code) {
    return (
      <fetcher.Form
        method="post"
        action="/cart"
        className="bg-accent text-accent-foreground flex items-center justify-between gap-3 rounded-md px-4 py-2"
      >
        <p className="text-sm">
          <strong>{quote.discount.code}</strong> applied
        </p>
        <SubmitButton fetcher={fetcher} variant="ghost" size="sm" name="intent" value="remove-code">
          Remove
        </SubmitButton>
      </fetcher.Form>
    );
  }
  const message =
    fetcher.data && !fetcher.data.ok
      ? fetcher.data.message
      : quote.discount_error
        ? discountErrorMessage(quote.discount_error)
        : null;
  return (
    <fetcher.Form method="post" action="/cart">
      <label htmlFor="discount-code" className="text-sm font-medium">
        Discount code
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input
          id="discount-code"
          name="code"
          defaultValue={code ?? ""}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={message ? "discount-error" : undefined}
          aria-invalid={Boolean(message)}
        />
        <SubmitButton fetcher={fetcher} variant="outline" name="intent" value="apply-code">
          Apply
        </SubmitButton>
      </div>
      {message && (
        <p id="discount-error" role="alert" className="text-destructive mt-1.5 text-sm">
          {message}
        </p>
      )}
    </fetcher.Form>
  );
}
