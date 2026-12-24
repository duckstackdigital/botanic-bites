import { formatMoney } from "./format";

/** Result of the quote_cart / quote_items database functions. */
export type QuoteLine = {
  variant_id: string;
  product_id: string;
  handle: string;
  title: string;
  /** Empty for products without options. */
  variant_title: string;
  sku: string;
  quantity: number;
  unit_price_cents: number;
  compare_at_price_cents: number | null;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  available: number;
  purchasable: boolean;
  image_path: string | null;
};

export type QuoteIssue = {
  variant_id: string;
  title: string;
  code: "sold_out" | "insufficient_stock";
  available: number;
};

export type DiscountErrorCode =
  | "not_found"
  | "not_active"
  | "expired"
  | "min_subtotal"
  | "min_quantity"
  | "used_up"
  | "already_used"
  | "first_order_only"
  | "no_eligible_items";

export type Quote = {
  lines: QuoteLine[];
  issues: QuoteIssue[];
  item_count: number;
  subtotal_cents: number;
  discount: {
    id: string;
    code: string | null;
    title: string;
    kind: "percentage" | "fixed" | "free_shipping";
    amount_cents: number;
  } | null;
  discount_error: { code: DiscountErrorCode; min_subtotal_cents: number | null; min_quantity: number | null } | null;
  discount_cents: number;
  shipping: { id: string; name: string; kind: "delivery" | "pickup" } | null;
  shipping_cents: number;
  total_cents: number;
};

export type PlaceOrderResult =
  | { ok: true; order_id: string; number: number; access_token: string; total_cents: number; needs_payment: boolean }
  | { ok: false; error: "cart_not_found" | "cart_empty" | "shipping_unavailable" }
  | { ok: false; error: "stock"; issues: QuoteIssue[] }
  | { ok: false; error: "price_changed"; quote: Quote };

export function discountErrorMessage(error: NonNullable<Quote["discount_error"]>): string {
  switch (error.code) {
    case "not_found":
      return "We don't recognise that code. Check the spelling and try again.";
    case "not_active":
      return "That code isn't active yet.";
    case "expired":
      return "That code is no longer available.";
    case "min_subtotal":
      return `Spend ${formatMoney(error.min_subtotal_cents ?? 0)} or more to use this code.`;
    case "min_quantity":
      return `Add at least ${error.min_quantity ?? 0} items to use this code.`;
    case "used_up":
      return "That code has been fully claimed.";
    case "already_used":
      return "You've already used that code.";
    case "first_order_only":
      return "That code is for first orders only.";
    case "no_eligible_items":
      return "That code doesn't apply to anything in your cart.";
  }
}

export function issueMessage(issue: QuoteIssue): string {
  return issue.code === "sold_out"
    ? `${issue.title} has sold out. Remove it to continue.`
    : `Only ${issue.available} of ${issue.title} left. Lower the quantity to continue.`;
}
