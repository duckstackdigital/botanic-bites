import { describe, expect, it } from "vitest";
import { pageTitle } from "~/lib/seo";

describe("page titles", () => {
  it.each([
    ["Sundews", "Sundews | Botanic Bites"],
    ["Sundews - Botanic Bites", "Sundews | Botanic Bites"],
    ["Sundews | Botanic Bites", "Sundews | Botanic Bites"],
    ["Botanic Bites gift card", "Botanic Bites gift card | Botanic Bites"],
  ])("ends %s with the shop name once", (title, expected) => {
    expect(pageTitle(title)).toBe(expected);
  });
});
