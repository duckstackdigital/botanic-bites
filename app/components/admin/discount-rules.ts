import { formatDateTime, formatMoney, fromLocalInput, parseMoney } from "~/lib/format";

/** The discount editor's state. Numbers stay as typed text until the server parses them. */
export type DiscountDraft = {
  automatic: boolean;
  code: string;
  title: string;
  kind: "percentage" | "fixed" | "free_shipping";
  value: string;
  appliesTo: "all" | "collections" | "products";
  collectionIds: string[];
  productIds: string[];
  excludesSale: boolean;
  minSubtotal: string;
  minQuantity: string;
  usageLimit: string;
  perCustomerLimit: string;
  firstOrderOnly: boolean;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export type DiscountState = "active" | "scheduled" | "expired" | "off";

export function discountState(
  discount: {
    is_active: boolean;
    starts_at: string;
    ends_at: string | null;
    usage_limit: number | null;
  },
  uses: number,
): DiscountState {
  const now = Date.now();
  if (discount.ends_at && Date.parse(discount.ends_at) <= now) return "expired";
  if (discount.usage_limit !== null && uses >= discount.usage_limit) return "expired";
  if (!discount.is_active) return "off";
  return Date.parse(discount.starts_at) > now ? "scheduled" : "active";
}

const names = (list: string[]) => (list.length <= 2 ? list.join(" and ") : `${list.length} chosen`);

/** The rule in one sentence, so the owner can check it says what they meant. */
export function summarise(draft: DiscountDraft, collections: string[], products: string[]): string {
  const amount = parseMoney(draft.value);
  let what: string;
  if (draft.kind === "free_shipping") what = "Free delivery";
  else if (draft.kind === "percentage") what = draft.value ? `${draft.value}% off` : "A percentage off";
  else what = amount === null ? "An amount off" : `${formatMoney(amount)} off`;

  const scope =
    draft.appliesTo === "all"
      ? "everything"
      : draft.appliesTo === "collections"
        ? `${names(collections) || "no collections yet"}`
        : `${names(products) || "no products yet"}`;
  if (draft.kind === "free_shipping") {
    if (draft.appliesTo !== "all") what += ` on orders with ${scope}`;
  } else what += ` ${scope}`;

  const conditions: string[] = [];
  const minimum = parseMoney(draft.minSubtotal);
  if (minimum) what += ` over ${formatMoney(minimum)}`;
  if (Number(draft.minQuantity) > 1) conditions.push(`when buying ${draft.minQuantity} or more items`);
  if (draft.excludesSale) conditions.push("not counting sale items");
  if (draft.firstOrderOnly) conditions.push("on a first order only");
  const perCustomer = Number(draft.perCustomerLimit);
  if (perCustomer) conditions.push(perCustomer === 1 ? "once per customer" : `${perCustomer} times per customer`);
  const total = Number(draft.usageLimit);
  if (total) conditions.push(total === 1 ? "for one order in total" : `for the first ${total} orders`);
  const starts = fromLocalInput(draft.startsAt);
  if (starts && Date.parse(starts) > Date.now()) conditions.push(`from ${formatDateTime(starts)}`);
  const ends = fromLocalInput(draft.endsAt);
  if (ends) conditions.push(`until ${formatDateTime(ends)}`);

  const rule = [what, ...conditions].join(", ");
  const off = draft.isActive ? "" : " Currently switched off.";
  if (!draft.automatic && !draft.code) return `${rule}, with a code.${off}`;
  const how = draft.automatic ? "Applies by itself" : `With code ${draft.code}`;
  // Only the words are lowered after the colon: "R50" must keep its capital.
  return `${how}: ${rule.replace(/^(A|An|Free) /, (word) => word.toLowerCase())}.${off}`;
}

/** A short random code without characters that are easy to misread. */
export function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => alphabet[n % alphabet.length]).join("");
}
