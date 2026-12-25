import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "~/lib/auth.server";

const next = (value: string | null) => safeRedirectPath(value, "/account");

describe("where people go after signing in", () => {
  it("keeps pages of this site", () => {
    expect(next("/checkout")).toBe("/checkout");
    expect(next("/admin/orders?status=all&page=2#top")).toBe("/admin/orders?status=all&page=2#top");
  });
  it("ignores every spelling of another site", () => {
    const elsewhere = [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/.//evil.example",
      "/a/..//evil.example",
      "javascript:alert(1)",
      "account",
      "",
      null,
    ];
    for (const value of elsewhere) expect(next(value), String(value)).toBe("/account");
  });
});
