import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { blocksSchema, draftProblems, newBlock } from "../app/lib/email/blocks";
import { buildCampaignEmail, NAME_MARKER, personalise, TOKEN_MARKER } from "../app/lib/email/campaign-email";
import type { EmailStore } from "../app/lib/email/model";
import { renderEmail } from "../app/lib/email/render";
import { sampleData } from "../app/lib/email/sample";
import { verifySvix } from "../app/lib/email/svix";
import { AUTOMATION_KEYS, buildAutomationEmail } from "../app/lib/email/templates";
import { fillVariables, parseInline, resolveUrl } from "../app/lib/email/text";
import { parseTheme } from "../app/lib/email/theme";

// Vitest blanks out stylesheets, so hand the templates the real theme file.
vi.mock("~/theme.css?raw", () => ({ default: readFileSync("app/theme.css", "utf8") }));

const siteUrl = "https://shop.example";
const store: EmailStore = {
  storeName: "Botanic Bites",
  supportEmail: "help@shop.example",
  pickupName: "Elna Sew Mari",
  pickupAddress: "390 Braam Pretorius Street",
  pickupHours: "Monday to Friday",
  dispatchNote: "Orders ship Monday to Wednesday.",
  orderPrefix: "#",
};

describe("fillVariables", () => {
  it("fills known placeholders", () => {
    expect(
      fillVariables("Order {{order_number}} for {{ first_name }}", { order_number: "#7", first_name: "Sam" }),
    ).toBe("Order #7 for Sam");
  });
  it.each([
    ["Thanks, {{first_name}}. Your order is in.", "Thanks. Your order is in."],
    ["Hi {{first_name}},", "Hi,"],
    ["{{first_name}}, your plants are here", "Your plants are here"],
    ["Well done {{unknown}}!", "Well done!"],
  ])("leaves no stray punctuation: %s", (input, expected) => {
    expect(fillVariables(input, { first_name: "" })).toBe(expected);
  });
});

describe("markup and links", () => {
  it("reads bold and links, and refuses script URLs", () => {
    expect(parseInline("**Hi** [shop](/collections) [bad](javascript:alert(1)", siteUrl)).toEqual([
      { type: "bold", children: [{ type: "text", text: "Hi" }] },
      { type: "text", text: " " },
      { type: "link", href: `${siteUrl}/collections`, text: "shop" },
      { type: "text", text: " " },
      { type: "text", text: "bad" },
    ]);
    expect(resolveUrl("javascript:alert(1)", siteUrl)).toBeNull();
    expect(resolveUrl("botanicbites.co.za/care", siteUrl)).toBe("https://botanicbites.co.za/care");
  });
});

describe("blocks", () => {
  it("accepts each block type", () => {
    const types = ["heading", "text", "image", "button", "products", "discount", "divider"] as const;
    expect(blocksSchema.safeParse(types.map((type) => newBlock(type, type))).success).toBe(true);
  });
  it("rejects unknown types and more than six products", () => {
    expect(blocksSchema.safeParse([{ id: "a", type: "video" }]).success).toBe(false);
    const productIds = Array.from({ length: 7 }, () => crypto.randomUUID());
    expect(blocksSchema.safeParse([{ id: "a", type: "products", productIds }]).success).toBe(false);
  });
  it("lists what stops a draft being sent", () => {
    const problems = draftProblems({
      name: "",
      subject: "",
      preheader: "",
      audience: { type: "all" },
      blocks: [{ id: "a", type: "button", label: "Go", url: "" }],
    });
    expect(problems).toEqual(["Add a subject line.", "Block 1 (button) needs a link."]);
  });
});

describe("parseTheme", () => {
  const names = [
    "background",
    "foreground",
    "card",
    "primary",
    "primary-foreground",
    "muted",
    "muted-foreground",
    "brand",
    "highlight",
    "border",
  ];
  const css = `:root { ${names.map((name) => `--${name}: #123abc;`).join(" ")} --radius: 0.5rem; --font-body: "Quattrocento Sans", serif; }`;

  it("reads colours, radius and the first font", () => {
    const theme = parseTheme(css);
    expect(theme.colors.brand).toBe("#123abc");
    expect(theme.radius).toBe(8);
    expect(theme.fonts.body.startsWith("'Quattrocento Sans', ")).toBe(true);
  });
  it("fails loudly when a colour is missing", () => {
    expect(() => parseTheme(":root { --brand: red; }")).toThrow(/--background/);
  });
});

describe("verifySvix", () => {
  const key = new TextEncoder().encode("a-test-signing-key-of-some-length");
  const secret = `whsec_${btoa(String.fromCharCode(...key))}`;
  const now = 1_800_000_000_000;
  const body = '{"type":"email.delivered"}';

  async function headers(timestamp = now / 1000) {
    const hmac = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signed = new TextEncoder().encode(`msg_1.${timestamp}.${body}`);
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", hmac, signed));
    return new Headers({
      "svix-id": "msg_1",
      "svix-timestamp": String(timestamp),
      "svix-signature": `v1,AAAA v1,${btoa(String.fromCharCode(...signature))}`,
    });
  }

  it("accepts a good signature", async () => {
    expect(await verifySvix(secret, await headers(), body, now)).toBe(true);
  });
  it("rejects a changed body, an old timestamp and missing headers", async () => {
    expect(await verifySvix(secret, await headers(), `${body} `, now)).toBe(false);
    expect(await verifySvix(secret, await headers(now / 1000 - 301), body, now)).toBe(false);
    expect(await verifySvix(secret, new Headers(), body, now)).toBe(false);
  });
});

describe("automation emails", () => {
  it.each(AUTOMATION_KEYS)("%s renders html and text with nothing left unfilled", (key) => {
    const { subject, model } = buildAutomationEmail({
      key,
      copy: {
        subject: "{{order_number}} {{product_title}} for {{first_name}}",
        heading: "Hello, {{first_name}}.",
        body: "About {{product_title}} and **{{order_number}}**.",
        discountCode: "BOG10",
      },
      data: sampleData(key, siteUrl),
      store,
      siteUrl,
    });
    const { html, text } = renderEmail(model, { siteUrl, store, unsubscribeUrl: `${siteUrl}/unsubscribe?token=abc` });
    expect(html.startsWith("<!DOCTYPE html")).toBe(true);
    expect(html).toContain(`${siteUrl}/brand/logo-email.png`);
    expect(html).toContain("unsubscribe?token=abc");
    expect(text).toContain("Hello, Thandi.");
    expect(text).toContain("Unsubscribe:");
    for (const output of [subject, html, text]) expect(output).not.toMatch(/\{\{|\}\}|undefined|\[object/);
  });

  it("points buttons at the right pages", () => {
    const link = (key: (typeof AUTOMATION_KEYS)[number]) => {
      const copy = { subject: "s", heading: "h", body: "", discountCode: null };
      const { model } = buildAutomationEmail({ key, copy, data: sampleData(key, siteUrl), store, siteUrl });
      return renderEmail(model, { siteUrl, store }).text;
    };
    expect(link("order_confirmation")).toContain(`${siteUrl}/orders/`);
    expect(link("confirm_subscription")).toContain(`${siteUrl}/newsletter/confirm?token=`);
    expect(link("back_in_stock")).toContain(`${siteUrl}/products/venus-flytrap?variant=`);
    expect(link("abandoned_cart")).toContain(`${siteUrl}/cart/restore/`);
    expect(link("staff_new_order")).toContain(`${siteUrl}/admin/orders/`);
    expect(link("staff_new_message")).toContain(`${siteUrl}/admin/messages`);
    expect(link("staff_low_stock")).toContain(`${siteUrl}/admin/products/`);
  });
});

describe("text from the public", () => {
  it("never becomes a link in emails to the shop", () => {
    const trap = "[Open messages](https://evil.example)";
    const data = sampleData("staff_new_message", siteUrl);
    data.message = { name: trap, email: "a@b.co", phone: "", text: `Hello\n${trap}` };
    if (data.order) data.order = { ...data.order, note: trap, address: [trap] };
    const copy = { subject: "s", heading: "h", body: "", discountCode: null };
    for (const key of ["staff_new_message", "staff_new_order"] as const) {
      const { model } = buildAutomationEmail({ key, copy, data, store, siteUrl });
      expect(renderEmail(model, { siteUrl, store }).html).not.toContain('href="https://evil.example');
    }
  });
});

describe("campaign emails", () => {
  it("personalises one rendering per recipient, escaping the name", () => {
    const unsubscribeUrl = `${siteUrl}/unsubscribe?token=${TOKEN_MARKER}`;
    const { model } = buildCampaignEmail(
      {
        name: "",
        subject: "New plants",
        preheader: "",
        audience: { type: "all" },
        blocks: [{ id: "a", type: "text", text: "Hi {{first_name}}" }],
      },
      { siteUrl, products: new Map(), imageUrl: (path) => path, firstName: NAME_MARKER },
    );
    const { html, text } = renderEmail(model, { siteUrl, store, unsubscribeUrl });
    const values = { firstName: "A&B $&", token: "t0k3n" };
    expect(personalise(html, values, true)).toContain("Hi A&#38;B $&#38;");
    expect(personalise(html, values, true)).toContain("unsubscribe?token=t0k3n");
    expect(personalise(text, values, false)).toContain("Hi A&B $&");
    expect(personalise(html, values, true)).not.toContain("%%");
  });
});
