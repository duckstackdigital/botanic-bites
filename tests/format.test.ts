import { describe, expect, it } from "vitest";
import { decodeEntities } from "~/lib/entities";
import { formatMoney, fromLocalInput, parseMoney, slugify, toLocalInput } from "~/lib/format";

describe("money", () => {
  it("shows cents only when there are any", () => {
    expect(formatMoney(45000)).toBe("R450");
    expect(formatMoney(12950)).toBe("R129.50");
    expect(formatMoney(125000)).toMatch(/^R1\s250$/);
    expect(formatMoney(0)).toBe("R0");
  });
  it("reads what people type", () => {
    expect(parseMoney("R 1 250,50")).toBe(125050);
    expect(parseMoney("19.99")).toBe(1999);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("")).toBeNull();
    // More than the database can store.
    expect(parseMoney("21474836.47")).toBe(2147483647);
    expect(parseMoney("21474836.48")).toBeNull();
  });
});

describe("dates and handles", () => {
  it("round-trips South African time", () => {
    expect(fromLocalInput("2027-01-31T23:59")).toBe("2027-01-31T21:59:00.000Z");
    expect(toLocalInput("2027-01-31T21:59:00.000Z")).toBe("2027-01-31T23:59");
    expect(fromLocalInput("2027-01-31T23:59:30")).toBe("2027-01-31T21:59:00.000Z");
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("2027-13-45T99:99")).toBeNull();
  });
  it("makes clean URL handles", () => {
    expect(slugify('Tropical Sundew-D. Capensis "Red”')).toBe("tropical-sundew-d-capensis-red");
  });
});

describe("HTML entities", () => {
  it("turns them back into characters", () => {
    expect(decodeEntities("Bits &amp; bobs &#8211; &#x2013; &QUOT;")).toBe('Bits & bobs – – "');
  });
  it("leaves anything that is not one as it was", () => {
    const odd = "&#abc; &#99999999; &#x110000; &constructor; R&D;";
    expect(decodeEntities(odd)).toBe(odd);
  });
});
