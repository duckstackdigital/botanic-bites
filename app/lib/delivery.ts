import { formatMoney } from "./format";

export type DeliveryMethod = {
  kind: string;
  price_cents: number;
  free_over_cents: number | null;
};

/** "R130 by courier. Free over R1,000.", for pages that come before checkout. Null when the shop only offers collection. */
export function courierNote(methods: DeliveryMethod[]): string | null {
  const couriers = methods.filter((method) => method.kind === "delivery").sort((a, b) => a.price_cents - b.price_cents);
  const cheapest = couriers[0];
  if (!cheapest) return null;
  if (cheapest.price_cents === 0) return "Free courier delivery.";
  const varies = couriers.some((method) => method.price_cents !== cheapest.price_cents);
  const price = `${varies ? "From " : ""}${formatMoney(cheapest.price_cents)} by courier.`;
  return cheapest.free_over_cents ? `${price} Free over ${formatMoney(cheapest.free_over_cents)}.` : price;
}

export const canCollect = (methods: DeliveryMethod[]) => methods.some((method) => method.kind === "pickup");

/** "R130 by courier, or collect for free.", for places with room for one sentence. */
export function deliveryNote(methods: DeliveryMethod[]): string | null {
  const courier = courierNote(methods);
  if (!canCollect(methods)) return courier;
  return courier ? courier.replace(/\.$/, ", or collect for free.") : "Collect for free.";
}
