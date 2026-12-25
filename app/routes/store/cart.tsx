import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { data, Link, useFetcher, useRouteLoaderData, useSubmit } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { isPartlyDiscounted } from "~/components/checkout/quote-lines";
import { Totals } from "~/components/checkout/totals";
import { OnChange } from "~/components/store/on-change";
import { PlantName, plantNameText } from "~/components/store/plant-name";
import { QuantityStepper } from "~/components/store/quantity-stepper";
import { TwoTouchTrap } from "~/components/store/two-touch-trap";
import { StoredImage } from "~/components/stored-image";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription } from "~/components/ui/alert";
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
import { BEGINNER_COLLECTION, MAX_LINE_QUANTITY } from "~/lib/constants";
import { cloudflareContext } from "~/lib/context.server";
import { formatMoney, pluralise } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import { createServiceClient, type Db } from "~/lib/supabase.server";
import type { Route } from "./+types/cart";
import type { StoreLayoutData } from "./layout";

export type CartActionResult = { ok: boolean; message: string; count: number };

export const meta: Route.MetaFunction = () => [
  { title: "Your cart | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export async function loader({ request, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const cartId = await readCartId(request, env);
  if (!cartId) return { quote: null, code: null, deliveryText: undefined, unpaid: null };
  const db = createServiceClient(env);
  const [quote, cart, methods] = await Promise.all([
    getQuote(db, cartId),
    db
      .from("carts")
      .select(
        "discount_code, orders!carts_pending_order_id_fkey(access_token, total_cents, payment_status, cancelled_at)",
      )
      .eq("id", cartId)
      .maybeSingle(),
    db.from("shipping_methods").select("id, kind").eq("is_active", true),
  ]);
  const order = cart.data?.orders;
  return {
    quote,
    code: (cart.data?.discount_code as string | null) ?? null,
    deliveryText: quote?.lines.length ? await deliveryText(db, cartId, methods.data ?? []) : undefined,
    unpaid:
      order?.payment_status === "pending" && !order.cancelled_at
        ? { token: order.access_token, totalCents: order.total_cents }
        : null,
  };
}

/** "R130 by courier, or collect free", priced by the database for exactly this cart. */
async function deliveryText(db: Db, cartId: string, methods: { id: string; kind: string }[]): Promise<string> {
  const prices = await Promise.all(
    methods.map(async ({ id, kind }) => ({
      kind,
      cents: (await getQuote(db, cartId, { shippingMethodId: id }))?.shipping_cents ?? 0,
    })),
  );
  const courier = prices.filter((price) => price.kind === "delivery").map((price) => price.cents);
  const collectFree = prices.some((price) => price.kind === "pickup" && price.cents === 0);
  if (!courier.length) return collectFree ? "Collect free" : "Worked out at checkout";
  const lowest = Math.min(...courier);
  if (lowest === 0) return "Free";
  const from = courier.some((cents) => cents !== lowest) ? "From " : "";
  return `${from}${formatMoney(lowest)} by courier${collectFree ? ", or collect free" : ""}`;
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
  z.object({
    intent: z.literal("apply-code"),
    code: z.string().trim().min(1, "Enter a code").max(40, "That code is too long"),
  }),
  z.object({ intent: z.literal("remove-code") }),
]);

export async function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const form = parseForm(actionSchema, await request.formData());
  if (!form.ok) {
    const message = form.errors.code ?? "That didn't work. Refresh the page and try again.";
    return data({ ok: false, message, count: 0 }, { status: 400 });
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
      else result.message = `Added ${await variantName(db, form.data.variantId)}`;
      break;
    }
    case "update":
      await setLineQuantity(db, cartId, form.data.variantId, form.data.quantity);
      break;
    case "apply-code": {
      // Slows down guessing at codes.
      if (await isRateLimited(request, env, "code")) {
        result = { ok: false, message: RATE_LIMIT_MESSAGE };
        break;
      }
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

/** "Sarracenia Leucophylla, Small", so people can see that the right size went in. */
async function variantName(db: Db, variantId: string): Promise<string> {
  const { data: variant } = await db
    .from("product_variants")
    .select("title, products(title)")
    .eq("id", variantId)
    .single();
  if (!variant) return "to your cart";
  const plant = plantNameText(variant.products.title);
  return variant.title === "Default" ? plant : `${plant}, ${variant.title}`;
}

export default function CartPage({ loaderData }: Route.ComponentProps) {
  const { quote, code, deliveryText, unpaid } = loaderData;
  const count = quote?.lines.length ?? 0;
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef(count);

  // The button that was pressed is gone, so keyboard and screen reader users carry on from the top.
  useEffect(() => {
    if (count < previous.current) title.current?.focus({ preventScroll: true });
    previous.current = count;
  }, [count]);

  if (!quote || count === 0) return <EmptyCart titleRef={title} />;

  const problem = quote.issues[0];
  const partly = isPartlyDiscounted(quote.lines.map((line) => ({ discounted: line.discount_cents > 0 })));
  const showProblem = () => {
    const line = document.getElementById(`line-${problem?.variant_id}`);
    line?.scrollIntoView({ block: "center" });
    line?.focus({ preventScroll: true });
  };
  return (
    <div className="container-page pt-8 pb-28 lg:pt-12 lg:pb-0">
      <h1 ref={title} tabIndex={-1} className="text-3xl font-medium outline-none">
        Your cart
      </h1>
      {unpaid && (
        <Alert className="mt-5">
          <AlertDescription className="text-foreground flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            You have an unpaid order for {formatMoney(unpaid.totalCents)}.
            <Button asChild variant="outline">
              <Link to={`/checkout/pay/${unpaid.token}?cancelled=1`}>Finish paying</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <ul className="divide-y border-y">
          {quote.lines.map((line) => (
            <CartLine key={line.variant_id} line={line} quote={quote} showSaving={partly} />
          ))}
        </ul>
        <aside className="grid content-start gap-6">
          {!(code && quote.discount?.code) && <DiscountCode quote={quote} code={code} />}
          <Totals
            subtotalCents={quote.subtotal_cents}
            discountCents={quote.discount_cents}
            discountLabel={quote.discount?.code ?? quote.discount?.title}
            discountAction={quote.discount?.code && <RemoveCode />}
            shippingCents={quote.discount?.kind === "free_shipping" ? 0 : null}
            shippingText={deliveryText}
            totalLabel="Total before delivery"
            totalCents={quote.total_cents}
          />
          {quote.discount?.kind === "free_shipping" && quote.discount.code && (
            <p className="text-sm">
              <strong>{quote.discount.code}</strong> gives you free delivery.
              <RemoveCode />
            </p>
          )}
          <div className="bg-background fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:p-0">
            <p className="lg:hidden">
              <OnChange
                value={quote.total_cents}
                effect="fade-in-0 duration-150"
                className="block text-lg leading-tight font-bold tabular-nums"
              >
                {formatMoney(quote.total_cents)}
              </OnChange>
              <span className="text-muted-foreground block text-sm">before delivery</span>
            </p>
            {problem ? (
              <Button size="lg" variant="outline" className="flex-1" onClick={showProblem}>
                Fix {pluralise(quote.issues.length, "item")} to check out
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

function EmptyCart({ titleRef }: { titleRef: React.Ref<HTMLHeadingElement> }) {
  const collections = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.collections ?? [];
  const beginners = collections.some((collection) => collection.handle === BEGINNER_COLLECTION);
  return (
    <div className="container-page py-10">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <TwoTouchTrap />
          </EmptyMedia>
          <EmptyTitle>
            <h1 ref={titleRef} tabIndex={-1} className="outline-none">
              Your cart is empty
            </h1>
          </EmptyTitle>
          <EmptyDescription>Not sure where to begin? Venus flytraps are a good first plant.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="sm:flex-row sm:justify-center">
          {beginners && (
            <Button asChild size="lg">
              <Link to={`/collections/${BEGINNER_COLLECTION}`}>See good first plants</Link>
            </Button>
          )}
          <Button asChild size="lg" variant={beginners ? "outline" : "default"}>
            <Link to="/collections/shop-all">Shop all plants</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}

const UNDO_MS = 8000;

function CartLine({ line, quote, showSaving }: { line: QuoteLine; quote: Quote; showSaving: boolean }) {
  const fetcherKey = `cart-line-${line.variant_id}`;
  const fetcher = useFetcher<CartActionResult>({ key: fetcherKey });
  const submit = useSubmit();
  const issue = quote.issues.find((item) => item.variant_id === line.variant_id);
  const pending = fetcher.formData?.get("quantity");
  const quantity = pending == null ? line.quantity : Number(pending);
  const update = (next: number) =>
    submit(
      { intent: "update", variantId: line.variant_id, quantity: next },
      { method: "post", action: "/cart", navigate: false, fetcherKey },
    );
  const remove = () => {
    update(0);
    toast(`Removed ${plantNameText(line.title)}`, {
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => update(line.quantity) },
    });
  };
  if (quantity === 0) return null;
  const href = `/products/${line.handle}?variant=${line.variant_id}`;
  return (
    <li
      id={`line-${line.variant_id}`}
      tabIndex={-1}
      className="flex gap-4 py-5 outline-none"
      aria-busy={fetcher.state !== "idle"}
    >
      <Link to={href} tabIndex={-1} aria-hidden className="shrink-0">
        <StoredImage path={line.image_path} alt="" sizes="6rem" className="h-28 w-21 rounded-md sm:h-32 sm:w-24" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link to={href} className="leading-snug underline-offset-4 hover:underline">
              <PlantName title={line.title} layout="inline" />
            </Link>
            {line.variant_title && <p className="text-muted-foreground mt-0.5 text-sm">{line.variant_title}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="-mt-2 -mr-2 size-11 shrink-0"
            onClick={remove}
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
            {showSaving && line.discount_cents > 0 && (
              <s className="text-muted-foreground block text-sm">{formatMoney(line.subtotal_cents)}</s>
            )}
            <span className="font-bold">{formatMoney(showSaving ? line.total_cents : line.subtotal_cents)}</span>
          </p>
        </div>
      </div>
    </li>
  );
}

function RemoveCode() {
  const fetcher = useFetcher<CartActionResult>();
  return (
    <fetcher.Form method="post" action="/cart" className="ml-1 inline-block">
      <SubmitButton
        fetcher={fetcher}
        variant="link"
        name="intent"
        value="remove-code"
        aria-label="Remove discount code"
        className="-my-3 h-11 px-2 underline"
      >
        Remove
      </SubmitButton>
    </fetcher.Form>
  );
}

function DiscountCode({ quote, code }: { quote: Quote; code: string | null }) {
  const fetcher = useFetcher<CartActionResult>();
  const message =
    fetcher.data && !fetcher.data.ok
      ? fetcher.data.message
      : quote.discount_error
        ? discountErrorMessage(quote.discount_error)
        : null;
  return (
    <fetcher.Form method="post" action="/cart">
      <label htmlFor="discount-code" className="text-sm font-bold">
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
