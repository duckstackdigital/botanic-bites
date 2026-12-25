import type { AutomationKey, OrderData, TemplateData } from "./templates";

const items = [
  { title: "Venus flytrap", detail: "Medium × 2", price: "R300", imageUrl: null },
  { title: "Cape sundew", detail: "× 1", price: "R90", imageUrl: null },
];

/** Stand-in details for previews and test sends. Nothing here reaches a customer. */
export function sampleData(key: AutomationKey, siteUrl: string): TemplateData {
  const isPickup = key === "order_ready_for_pickup";
  const order: OrderData = {
    id: "00000000-0000-4000-8000-000000000001",
    accessToken: "00000000-0000-4000-8000-000000000002",
    number: 1001,
    customerName: "Thandi Nkosi",
    customerEmail: "thandi@example.com",
    items,
    subtotalCents: 39000,
    discountCents: 3900,
    discountLabel: "SAMPLE10",
    shippingCents: isPickup ? 0 : 13000,
    totalCents: isPickup ? 35100 : 48100,
    shippingName: isPickup ? "Collect in store" : "The Courier Guy Economy",
    isPickup,
    address: ["Thandi Nkosi", "12 Protea Road", "Hatfield, Pretoria", "Gauteng 0083"],
    note: "",
    courier: "The Courier Guy",
    trackingNumber: "TCG123456",
    trackingUrl: "https://portal.thecourierguy.co.za/track?ref=TCG123456",
    cancelReason: "Cancelled at your request",
  };
  return {
    firstName: "Thandi",
    order,
    refundCents: 9000,
    confirmToken: "00000000-0000-4000-8000-000000000003",
    product: {
      productId: "00000000-0000-4000-8000-000000000004",
      variantId: "00000000-0000-4000-8000-000000000005",
      handle: "venus-flytrap",
      title: "Venus flytrap",
      url: `${siteUrl}/products/venus-flytrap`,
      imageUrl: `${siteUrl}/brand/hero-sm.webp`,
      price: "R150",
      available: 2,
    },
    cart: { id: "00000000-0000-4000-8000-000000000006", items, subtotalCents: 39000 },
    message: {
      name: "Thandi Nkosi",
      email: "thandi@example.com",
      phone: "082 555 0101",
      text: "Hi! Do you have any large Venus flytraps coming in soon?",
    },
    careGuides: [{ title: "Venus flytrap care", url: `${siteUrl}/care-guides` }],
    invite: { url: `${siteUrl}/admin-invite`, isNew: true },
  };
}
