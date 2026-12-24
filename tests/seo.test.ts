import { describe, expect, it } from "vitest";
import { htmlToText } from "~/lib/sanitize";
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

it("reads HTML as plain text, with real characters", () => {
  expect(htmlToText("<h2>Refunds &amp; Returns</h2>\n<p>Under R50&nbsp;is fine &lt;3</p>")).toBe(
    "Refunds & Returns Under R50 is fine <3",
  );
});
