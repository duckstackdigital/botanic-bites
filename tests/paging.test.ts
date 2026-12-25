import { describe, expect, it } from "vitest";
import { leaveMissingPage, pageNumber } from "~/lib/paging.server";

const list = (query: string) => new URL(`https://shop.test/admin/orders${query}`);

describe("page numbers in admin lists", () => {
  it("falls back to the first page", () => {
    expect(pageNumber(list("?page=3"))).toBe(3);
    expect(pageNumber(list("?page=1.5"))).toBe(1);
    for (const page of ["", "0", "-2", "abc", "Infinity", "1e99"])
      expect(pageNumber(list(`?page=${page}`)), page).toBe(1);
  });
  it("leaves a page that no longer exists, keeping the filters", () => {
    expect(() => leaveMissingPage(list("?page=9"), null)).not.toThrow();
    let answer: unknown;
    try {
      leaveMissingPage(list("?status=sent&page=9"), { code: "PGRST103" });
    } catch (thrown) {
      answer = thrown;
    }
    expect((answer as Response).headers.get("Location")).toBe("/admin/orders?status=sent");
  });
});
