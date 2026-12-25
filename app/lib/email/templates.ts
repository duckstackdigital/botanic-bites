import { formatMoney } from "../format";
import type { EmailModel, EmailStore, LineItem, ProductTile, Section } from "./model";
import { asTyped, cleanName, fillVariables, type Variables } from "./text";

export const AUTOMATION_KEYS = [
  "order_confirmation",
  "order_shipped",
  "order_ready_for_pickup",
  "order_cancelled",
  "order_refunded",
  "confirm_subscription",
  "welcome",
  "back_in_stock",
  "abandoned_cart",
  "care_follow_up",
  "staff_new_order",
  "staff_new_message",
  "staff_low_stock",
  "staff_invite",
] as const;

export type AutomationKey = (typeof AUTOMATION_KEYS)[number];

export const isAutomationKey = (value: string): value is AutomationKey =>
  (AUTOMATION_KEYS as readonly string[]).includes(value);

/** Only these are held back before sending; the others go out as soon as they are queued. */
export const DELAYED_KEYS: AutomationKey[] = ["abandoned_cart", "care_follow_up"];
export const DISCOUNT_KEYS: AutomationKey[] = ["welcome", "abandoned_cart"];

/** Placeholders each automation can use, shown in the editor. */
export function variablesFor(key: AutomationKey): string[] {
  if (key === "staff_invite") return [];
  if (key === "back_in_stock" || key === "staff_low_stock") return ["product_title"];
  if (key.startsWith("order_") || key === "staff_new_order") return ["first_name", "order_number"];
  if (key === "care_follow_up") return ["first_name", "order_number"];
  return ["first_name"];
}

export type AutomationCopy = { subject: string; heading: string; body: string; discountCode: string | null };

export type OrderData = {
  id: string;
  accessToken: string;
  number: number;
  customerName: string;
  customerEmail: string;
  items: LineItem[];
  subtotalCents: number;
  discountCents: number;
  discountLabel: string | null;
  shippingCents: number;
  totalCents: number;
  shippingName: string;
  isPickup: boolean;
  address: string[];
  note: string;
  courier: string;
  trackingNumber: string;
  trackingUrl: string;
  cancelReason: string | null;
};

export type ProductData = ProductTile & { productId: string; variantId: string; handle: string; available: number };

export type TemplateData = {
  firstName?: string;
  order?: OrderData;
  refundCents?: number;
  confirmToken?: string;
  product?: ProductData;
  cart?: { id: string; items: LineItem[]; subtotalCents: number };
  careGuides?: { title: string; url: string }[];
  message?: { name: string; email: string; phone: string; text: string };
  /** `isNew` when they still have to choose a password. */
  invite?: { url: string; isNew: boolean };
};

type Input = {
  key: AutomationKey;
  copy: AutomationCopy;
  data: TemplateData;
  store: EmailStore;
  siteUrl: string;
};

export function buildAutomationEmail({ key, copy, data, store, siteUrl }: Input): {
  subject: string;
  model: EmailModel;
} {
  const variables: Variables = {
    first_name: cleanName(data.firstName),
    order_number: data.order ? `${store.orderPrefix}${data.order.number}` : "",
    product_title: data.product?.title ?? "",
  };
  const fill = (text: string) => fillVariables(text, variables);
  const subject = fill(copy.subject).replace(/[\r\n]+/g, " ");
  const body = fill(copy.body);

  const sections: Section[] = [{ type: "heading", text: fill(copy.heading) }];
  if (body.trim()) sections.push({ type: "text", text: body });
  sections.push(...content(key, copy, data, store, siteUrl));

  return { subject, model: { preview: body.split("\n")[0] || subject, sections, reason: reasonFor(key) } };
}

function reasonFor(key: AutomationKey): string | undefined {
  switch (key) {
    case "welcome":
      return "You are getting this because you subscribed to our emails.";
    case "abandoned_cart":
      return "You are getting this because you left plants in your cart.";
    case "care_follow_up":
      return "You are getting this because you bought plants from us.";
    case "confirm_subscription":
      return "If you did not ask to subscribe, ignore this email and nothing will happen.";
    case "staff_invite":
      return "If you were not expecting this, ignore it and nothing will happen.";
    case "back_in_stock":
      return "You are getting this once, because you asked us to tell you about this plant.";
    default:
      return undefined;
  }
}

function content(
  key: AutomationKey,
  copy: AutomationCopy,
  data: TemplateData,
  store: EmailStore,
  siteUrl: string,
): Section[] {
  const { order, product, cart } = data;
  const orderButton = (label: string): Section[] =>
    order ? [{ type: "button", label, href: `${siteUrl}/orders/${order.accessToken}` }] : [];
  const code = (note: string): Section[] =>
    copy.discountCode ? [{ type: "code", code: copy.discountCode, note }] : [];
  const orderNumber: Section[] = order
    ? [{ type: "text", text: `Order **${store.orderPrefix}${order.number}**`, muted: true }]
    : [];
  const when = (condition: unknown, section: Section): Section[] => (condition ? [section] : []);

  switch (key) {
    case "order_confirmation":
      if (!order) return [];
      return [
        ...orderNumber,
        ...orderSummary(order),
        destination(order, store),
        ...when(!order.isPickup && store.dispatchNote, { type: "text", text: store.dispatchNote, muted: true }),
        ...orderButton("View your order"),
      ];
    case "order_shipped":
      if (!order) return [];
      return [
        ...orderNumber,
        {
          type: "details",
          title: "Tracking",
          lines: [
            order.courier || order.shippingName,
            order.trackingNumber ? `Tracking number: ${order.trackingNumber}` : "",
          ].filter(Boolean),
        },
        ...(order.trackingUrl
          ? when(true, { type: "button", label: "Track your parcel", href: order.trackingUrl })
          : orderButton("View your order")),
      ];
    case "order_ready_for_pickup":
      if (!order) return [];
      return [...orderNumber, destination(order, store), ...orderButton("View your order")];
    case "order_cancelled":
      if (!order) return [];
      return [
        ...when(order.cancelReason, { type: "details", title: "Reason", lines: [order.cancelReason ?? ""] }),
        ...orderSummary(order),
        ...orderButton("View your order"),
      ];
    case "order_refunded":
      if (!order) return [];
      return [
        { type: "totals", rows: [], total: ["Refunded", formatMoney(data.refundCents ?? 0)] },
        ...orderButton("View your order"),
      ];
    case "confirm_subscription":
      return [
        {
          type: "button",
          label: "Confirm my email address",
          href: `${siteUrl}/newsletter/confirm?token=${data.confirmToken ?? ""}`,
        },
      ];
    case "welcome":
      return [
        ...code("Enter this code in your cart."),
        { type: "button", label: "Shop plants", href: `${siteUrl}/collections` },
      ];
    case "back_in_stock": {
      if (!product) return [];
      const url = `${siteUrl}/products/${product.handle}?variant=${product.variantId}`;
      return [
        ...when(product.imageUrl, { type: "image", src: product.imageUrl ?? "", alt: product.title, href: url }),
        {
          type: "details",
          title: product.title,
          lines: [product.wasPrice ? `${product.price} (was ${product.wasPrice})` : product.price],
        },
        { type: "button", label: "Get yours", href: url },
      ];
    }
    case "abandoned_cart":
      if (!cart) return [];
      return [
        { type: "items", items: cart.items },
        { type: "totals", rows: [], total: ["Subtotal", formatMoney(cart.subtotalCents)] },
        ...code("Enter this code in your cart."),
        { type: "button", label: "Return to your cart", href: `${siteUrl}/cart/restore/${cart.id}` },
      ];
    case "care_follow_up": {
      const guides = data.careGuides ?? [];
      return [
        ...when(guides.length, {
          type: "details",
          title: "Care guides for your plants",
          lines: guides.map((guide) => `[${guide.title.replace(/[[\]]/g, "")}](${guide.url})`),
        }),
        { type: "button", label: "Read care guides", href: `${siteUrl}/care-guides` },
      ];
    }
    case "staff_new_order":
      if (!order) return [];
      return [
        {
          type: "details",
          title: "Customer",
          lines: [order.customerName, order.customerEmail, order.note ? `Note: ${order.note}` : ""]
            .filter(Boolean)
            .map(asTyped),
        },
        ...orderSummary(order),
        destination(order, store),
        { type: "button", label: "Open the order", href: `${siteUrl}/admin/orders/${order.id}` },
      ];
    case "staff_new_message": {
      const { message } = data;
      if (!message) return [];
      return [
        {
          type: "details",
          title: "From",
          lines: [message.name, message.email, message.phone].filter(Boolean).map(asTyped),
        },
        { type: "details", title: "Message", lines: asTyped(message.text).split("\n") },
        { type: "button", label: "Open messages", href: `${siteUrl}/admin/messages` },
      ];
    }
    case "staff_invite": {
      const { invite } = data;
      if (!invite) return [];
      return [
        { type: "button", label: invite.isNew ? "Create your password" : "Open the admin", href: invite.url },
        ...when(invite.isNew, { type: "text", text: "The link works once, for 7 days.", muted: true }),
      ];
    }
    case "staff_low_stock":
      if (!product) return [];
      return [
        { type: "details", title: product.title, lines: [`${product.available} available`] },
        { type: "button", label: "Open the product", href: `${siteUrl}/admin/products/${product.productId}` },
      ];
  }
}

function orderSummary(order: OrderData): Section[] {
  const rows: [string, string][] = [["Subtotal", formatMoney(order.subtotalCents)]];
  if (order.discountCents > 0) {
    rows.push([
      order.discountLabel ? `Discount (${order.discountLabel})` : "Discount",
      `-${formatMoney(order.discountCents)}`,
    ]);
  }
  rows.push([order.isPickup ? "Collection" : "Delivery", formatMoney(order.shippingCents)]);
  return [
    { type: "items", items: order.items },
    { type: "totals", rows, total: ["Total", formatMoney(order.totalCents)] },
  ];
}

function destination(order: OrderData, store: EmailStore): Section {
  return order.isPickup
    ? {
        type: "details",
        title: "Collect from",
        lines: [store.pickupName, store.pickupAddress, store.pickupHours].filter(Boolean),
      }
    : { type: "details", title: order.shippingName || "Delivery to", lines: order.address.map(asTyped) };
}
