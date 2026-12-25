import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, type ShouldRevalidateFunctionArgs, useFetcher } from "react-router";
import { QuoteLines } from "~/components/checkout/quote-lines";
import { Totals } from "~/components/checkout/totals";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { useFormErrors } from "~/hooks/use-form-errors";
import { issueMessage, type PlaceOrderResult, type Quote } from "~/lib/cart";
import { getQuote, readCartId } from "~/lib/cart.server";
import {
  addressSchema,
  contactSchema,
  type DeliveryAddress,
  deliveryCheckoutSchema,
  pickupCheckoutSchema,
} from "~/lib/checkout";
import { PROVINCES } from "~/lib/constants";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { formatMoney } from "~/lib/format";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/checkout";

export async function loader({ request, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db: visitorDb, user } = context.get(sessionContext);
  const cartId = await readCartId(request, env);
  if (!cartId) throw redirect("/cart");
  const db = createServiceClient(env);

  const [methodRows, cart, customer] = await Promise.all([
    db
      .from("shipping_methods")
      .select("id, name, description, kind, provinces")
      .eq("is_active", true)
      .order("position"),
    db.from("carts").select("email, first_name, accepts_marketing, pending_order_id").eq("id", cartId).maybeSingle(),
    user
      ? visitorDb
          .from("customers")
          .select("email, first_name, last_name, phone, addresses(*)")
          .eq("user_id", user.id)
          .maybeSingle()
      : null,
  ]);
  const methods = must(methodRows);
  // Priced up front, so switching between delivery and pickup is instant.
  const quotes = await Promise.all(methods.map((method) => getQuote(db, cartId, { shippingMethodId: method.id })));
  const first = quotes[0];
  if (!first || first.lines.length === 0 || first.issues.length > 0) throw redirect("/cart");

  // Someone back from an unfinished payment should not have to type everything again.
  const pendingId = cart.data?.pending_order_id;
  const { data: attempt } = pendingId
    ? await db
        .from("orders")
        .select("first_name, last_name, phone, shipping_address, shipping_method_id, customer_note")
        .eq("id", pendingId)
        .eq("payment_status", "pending")
        .maybeSingle()
    : { data: null };

  const profile = customer?.data;
  const saved = profile?.addresses.find((item) => item.is_default) ?? profile?.addresses[0];
  const typed = attempt?.shipping_address as Partial<DeliveryAddress> | null | undefined;
  return {
    signedIn: Boolean(user),
    options: methods.map((method, index) => ({ ...method, quote: quotes[index] as Quote })),
    contact: {
      email: profile?.email ?? user?.email ?? cart.data?.email ?? "",
      // The parcel goes to the person at the saved address, who may not be the account holder.
      first_name: attempt?.first_name || saved?.first_name || profile?.first_name || cart.data?.first_name || "",
      last_name: attempt?.last_name || saved?.last_name || profile?.last_name || "",
      phone: attempt?.phone || saved?.phone || profile?.phone || "",
      accepts_marketing: cart.data?.accepts_marketing ?? false,
    },
    address: typed?.line1 ? typed : (saved ?? null),
    methodId: attempt?.shipping_method_id ?? null,
    note: attempt?.customer_note ?? "",
  };
}

type ActionResult = { errors?: FieldErrors; message?: string };

export async function action({ request, context }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  const cartId = await readCartId(request, env);
  if (!cartId) throw redirect("/cart");
  const db = createServiceClient(env);
  const formData = await request.formData();

  // Saves the email as soon as it is typed, for the abandoned-cart reminder.
  if (formData.get("intent") === "contact") {
    const contact = parseForm(contactSchema, formData);
    if (contact.ok) await db.from("carts").update(contact.data).eq("id", cartId);
    return data<ActionResult>({});
  }

  const { data: method } = await db
    .from("shipping_methods")
    .select("kind")
    .eq("id", String(formData.get("shipping_method_id") ?? ""))
    .maybeSingle();
  const form = parseForm(method?.kind === "pickup" ? pickupCheckoutSchema : deliveryCheckoutSchema, formData);
  if (!form.ok) return data<ActionResult>({ errors: form.errors }, { status: 400 });
  // Every order holds stock, so nobody gets to place them by the dozen.
  if (await isRateLimited(request, env, "checkout")) {
    return data<ActionResult>({ message: RATE_LIMIT_MESSAGE }, { status: 429 });
  }

  const address = addressSchema.safeParse(form.data);
  const result = must(
    await db.rpc("place_order", {
      p_cart_id: cartId,
      p_details: { ...form.data, address: address.success ? address.data : null },
    }),
  ) as unknown as PlaceOrderResult;

  if (result.ok) {
    if (form.data.accepts_marketing) {
      await db.rpc("subscribe", {
        p_email: form.data.email,
        p_first_name: form.data.first_name,
        p_source: "checkout",
        p_confirmed: true,
      });
    }
    if (address.success) await saveFirstAddress(context, form.data, address.data);
    if (result.needs_payment) return redirect(`/checkout/pay/${result.access_token}`);
    ctx.waitUntil(flushOutbox(env));
    return redirect(`/orders/${result.access_token}`);
  }

  switch (result.error) {
    case "stock":
      return data<ActionResult>({ message: result.issues.map(issueMessage).join(" ") }, { status: 409 });
    case "price_changed":
      return data<ActionResult>(
        { message: `Your total is now ${formatMoney(result.quote.total_cents)}. Check it below, then continue.` },
        { status: 409 },
      );
    case "shipping_unavailable":
      return data<ActionResult>(
        { errors: { shipping_method_id: "That option isn't available for your province." } },
        { status: 400 },
      );
    default:
      throw redirect("/cart");
  }
}

/**
 * A refused order means the prices or stock on this page are out of date. The router keeps the old ones after an error
 * status, so without this the button would go on sending the old total and be refused every time.
 */
export function shouldRevalidate({ actionStatus, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return actionStatus === 409 || defaultShouldRevalidate;
}

/** Signed-in customers get their first address remembered for next time. */
async function saveFirstAddress(
  context: Route.ActionArgs["context"],
  contact: { first_name: string; last_name: string; phone: string },
  address: DeliveryAddress,
): Promise<void> {
  const { db, user } = context.get(sessionContext);
  if (!user) return;
  const { data: customer } = await db
    .from("customers")
    .select("id, addresses(id)")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!customer || customer.addresses.length > 0) return;
  await db.from("addresses").insert({
    ...address,
    customer_id: customer.id,
    first_name: contact.first_name,
    last_name: contact.last_name,
    phone: contact.phone,
    is_default: true,
  });
}

export default function Checkout({ loaderData, actionData }: Route.ComponentProps) {
  const { options, contact, address, signedIn, note } = loaderData;
  const { errors, onChange } = useFormErrors(actionData?.errors);
  const formRef = useRef<HTMLFormElement>(null);
  const contactFetcher = useFetcher();
  const [province, setProvince] = useState(address?.province ?? "");
  const [methodId, setMethodId] = useState(loaderData.methodId ?? options[0]?.id ?? "");
  const [marketing, setMarketing] = useState(contact.accepts_marketing);

  const isAvailable = (option: (typeof options)[number]) =>
    option.kind === "pickup" || option.provinces.length === 0 || !province || option.provinces.includes(province);
  const selected = options.find((option) => option.id === methodId) ?? options[0];
  const quote = selected.quote;

  // Take people straight to the first problem instead of making them look for it.
  useEffect(() => {
    if (actionData?.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [actionData]);

  const saveContact = (email: string, acceptsMarketing: boolean) => {
    if (!email.includes("@")) return;
    contactFetcher.submit(
      { intent: "contact", email, ...(acceptsMarketing && { accepts_marketing: "on" }) },
      { method: "post" },
    );
  };

  return (
    <div className="container-page lg:grid lg:grid-cols-[1fr_24rem] lg:gap-16 lg:pt-10">
      <MobileSummary quote={quote} />
      <Form ref={formRef} method="post" noValidate onChange={onChange} className="grid gap-10 pt-6 lg:pt-0">
        <h1 className="sr-only">Checkout</h1>
        {actionData?.message && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {actionData.message}{" "}
              <Link to="/cart" className="underline">
                Go to your cart
              </Link>
            </AlertDescription>
          </Alert>
        )}

        <Section
          title="Contact"
          aside={
            !signedIn && (
              <p className="text-sm">
                Have an account?{" "}
                <Link to="/login?next=%2Fcheckout" className="text-brand underline underline-offset-4">
                  Sign in
                </Link>
              </p>
            )
          }
        >
          <FormField
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            defaultValue={contact.email}
            error={errors.email}
            hint="For your order confirmation and tracking"
            onBlur={(event) => saveContact(event.currentTarget.value, marketing)}
          />
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox
              id="accepts_marketing"
              name="accepts_marketing"
              checked={marketing}
              onCheckedChange={(checked) => setMarketing(checked === true)}
            />
            <Label htmlFor="accepts_marketing" className="py-3 leading-snug font-normal">
              Email me about new plants, restocks and offers
            </Label>
          </div>
        </Section>

        <Section title="Delivery or pickup">
          <RadioGroup
            name="shipping_method_id"
            value={selected.id}
            onValueChange={setMethodId}
            aria-invalid={Boolean(errors.shipping_method_id)}
            className="gap-0 overflow-hidden rounded-lg border"
          >
            {options.map((option) => (
              <Label
                key={option.id}
                htmlFor={option.id}
                className={cn(
                  "bg-card has-data-[state=checked]:bg-accent flex cursor-pointer items-start gap-3 border-b p-4 font-normal last:border-b-0",
                  !isAvailable(option) && "opacity-50",
                )}
              >
                <RadioGroupItem id={option.id} value={option.id} disabled={!isAvailable(option)} className="mt-0.5" />
                <span className="flex-1">
                  <span className="block font-bold">{option.name}</span>
                  <span className="text-muted-foreground mt-1 block text-sm leading-snug">
                    {isAvailable(option) ? option.description : `Not available in ${province}`}
                  </span>
                </span>
                <span className="font-bold tabular-nums">
                  {option.quote.shipping_cents === 0 ? "Free" : formatMoney(option.quote.shipping_cents)}
                </span>
              </Label>
            ))}
          </RadioGroup>
          {errors.shipping_method_id && (
            <p role="alert" className="text-destructive text-sm">
              {errors.shipping_method_id}
            </p>
          )}
        </Section>

        <Section title={selected.kind === "pickup" ? "Who is collecting?" : "Where should we send it?"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="First name"
              name="first_name"
              autoComplete="given-name"
              required
              defaultValue={contact.first_name}
              error={errors.first_name}
            />
            <FormField
              label="Surname"
              name="last_name"
              autoComplete="family-name"
              required
              defaultValue={contact.last_name}
              error={errors.last_name}
            />
          </div>
          <FormField
            label="Phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            defaultValue={contact.phone}
            error={errors.phone}
            hint={
              selected.kind === "pickup"
                ? "In case we need to reach you about your order"
                : "The courier calls this number on the day"
            }
          />
          {/* Hidden rather than removed, so trying pickup does not wipe a typed address. Disabled fields are not sent. */}
          <fieldset
            hidden={selected.kind !== "delivery"}
            disabled={selected.kind !== "delivery"}
            className="grid min-w-0 gap-4"
          >
            <FormField
              label="Street address"
              name="line1"
              autoComplete="address-line1"
              required
              defaultValue={address?.line1}
              error={errors.line1}
            />
            <FormField
              label="Complex, unit or building"
              name="line2"
              autoComplete="address-line2"
              defaultValue={address?.line2}
              error={errors.line2}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Suburb"
                name="suburb"
                autoComplete="address-level3"
                required
                defaultValue={address?.suburb}
                error={errors.suburb}
              />
              <FormField
                label="Town or city"
                name="city"
                autoComplete="address-level2"
                required
                defaultValue={address?.city}
                error={errors.city}
              />
            </div>
            <div className="grid grid-cols-[1fr_7rem] gap-4">
              <div className="grid content-start gap-1.5 *:data-[slot=native-select-wrapper]:w-full">
                <Label htmlFor="province">Province</Label>
                <NativeSelect
                  id="province"
                  name="province"
                  autoComplete="address-level1"
                  required
                  value={province}
                  onChange={(event) => setProvince(event.target.value)}
                  aria-invalid={Boolean(errors.province)}
                  aria-describedby={errors.province ? "province-error" : undefined}
                  className="w-full"
                >
                  <NativeSelectOption value="">Choose</NativeSelectOption>
                  {PROVINCES.map((name) => (
                    <NativeSelectOption key={name} value={name}>
                      {name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {errors.province && (
                  <p id="province-error" role="alert" className="text-destructive text-sm">
                    {errors.province}
                  </p>
                )}
              </div>
              <FormField
                label="Postal code"
                name="postal_code"
                autoComplete="postal-code"
                inputMode="numeric"
                maxLength={4}
                required
                defaultValue={address?.postal_code}
                error={errors.postal_code}
              />
            </div>
          </fieldset>
          <FormField
            label="Note for us"
            name="customer_note"
            multiline
            rows={2}
            maxLength={500}
            defaultValue={note}
            error={errors.customer_note}
            hint="Gate codes, gift messages, plant questions"
          />
        </Section>

        <div className="grid gap-4 lg:hidden">
          <QuoteTotals quote={quote} />
          <CartLink quote={quote} />
        </div>
        <div>
          <input type="hidden" name="expected_total_cents" value={quote.total_cents} />
          <SubmitButton size="lg" className="w-full">
            {quote.total_cents > 0 ? `Pay ${formatMoney(quote.total_cents)} with Payfast` : "Place order"}
          </SubmitButton>
          <p className="text-muted-foreground mt-3 text-sm">
            {quote.total_cents > 0
              ? "You'll choose card, instant EFT or another method on Payfast's secure page. We never see your card details."
              : "Nothing to pay. We'll start packing your order."}
          </p>
        </div>
      </Form>

      <aside aria-label="Order summary" className="hidden lg:block">
        <div className="bg-card sticky top-8 grid gap-6 rounded-lg border p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-medium">Your order</h2>
          </div>
          <QuoteLines lines={summaryLines(quote)} />
          <QuoteTotals quote={quote} />
          <CartLink quote={quote} />
        </div>
      </aside>
    </div>
  );
}

function CartLink({ quote }: { quote: Quote }) {
  return (
    <Link to="/cart" className="text-brand py-1 text-sm underline underline-offset-4">
      {quote.discount?.code ? "Edit cart" : "Edit cart or add a discount code"}
    </Link>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-medium">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function MobileSummary({ quote }: { quote: Quote }) {
  return (
    <details className="group bg-card -mx-4 border-b px-4 sm:-mx-6 sm:px-6 lg:hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1.5">
          Your order
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </span>
        <span className="font-bold tabular-nums">{formatMoney(quote.total_cents)}</span>
      </summary>
      <div className="grid gap-4 pb-5">
        <QuoteLines lines={summaryLines(quote)} />
        <Link to="/cart" className="text-brand text-sm underline underline-offset-4">
          Edit cart
        </Link>
      </div>
    </details>
  );
}

function QuoteTotals({ quote }: { quote: Quote }) {
  return (
    <Totals
      subtotalCents={quote.subtotal_cents}
      discountCents={quote.discount_cents}
      discountLabel={quote.discount?.code ?? quote.discount?.title}
      shippingCents={quote.shipping_cents}
      shippingLabel={quote.shipping?.kind === "pickup" ? "Pickup" : "Delivery"}
      totalCents={quote.total_cents}
    />
  );
}

const summaryLines = (quote: Quote) =>
  quote.lines.map((line) => ({
    key: line.variant_id,
    title: line.title,
    variantTitle: line.variant_title,
    imagePath: line.image_path,
    quantity: line.quantity,
    subtotalCents: line.subtotal_cents,
    totalCents: line.total_cents,
  }));
