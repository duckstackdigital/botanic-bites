import { describe, expect, it } from "vitest";
import { deliveryNote } from "~/lib/delivery";

const courier = (free_over_cents: number | null) => ({ kind: "delivery", price_cents: 13000, free_over_cents });
const pickup = { kind: "pickup", price_cents: 0, free_over_cents: null };

describe("delivery in one sentence", () => {
  it.each([
    [[courier(null), pickup], "R130 by courier, or collect for free."],
    [[courier(100000), pickup], "R130 by courier. Free over R1 000, or collect for free."],
    [[courier(null)], "R130 by courier."],
    [[pickup], "Collect for free."],
    [[], null],
  ])("%j", (methods, note) => {
    expect(deliveryNote(methods)).toBe(note);
  });
});
