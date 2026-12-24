import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { buildPaymentForm, payfastConfig, verifyNotification } from "~/lib/payments/payfast.server";

const config = {
  host: "sandbox.payfast.co.za",
  merchantId: "10000100",
  merchantKey: "46f0cd694581a",
  passphrase: "jt7NOE43FZPn",
};
const payment = {
  orderId: "6f1c1c1e-0000-4000-8000-000000000001",
  orderName: "Botanic Bites order #1001",
  totalCents: 43333,
  email: "thandi@example.com",
  firstName: "Thandi",
  lastName: "O'Brien (née Nkosi)",
  returnUrl: "https://shop.example/orders/x?paid=1",
  cancelUrl: "https://shop.example/checkout/pay/x?cancelled=1",
  notifyUrl: "https://shop.example/webhooks/payfast",
};
const md5 = (text: string) => createHash("md5").update(text).digest("hex");

describe("buildPaymentForm", () => {
  it("formats the amount in rand and signs the fields in order", () => {
    const { action, fields } = buildPaymentForm(config, payment);
    expect(action).toBe("https://sandbox.payfast.co.za/eng/process");
    expect(Object.fromEntries(fields).amount).toBe("433.33");
    expect(fields.map(([name]) => name)).toEqual([
      "merchant_id",
      "merchant_key",
      "return_url",
      "cancel_url",
      "notify_url",
      "name_first",
      "name_last",
      "email_address",
      "m_payment_id",
      "amount",
      "item_name",
      "signature",
    ]);
  });

  it("encodes values the way PHP's urlencode does", () => {
    const { fields } = buildPaymentForm(config, payment);
    const encoded =
      "merchant_id=10000100&merchant_key=46f0cd694581a&return_url=https%3A%2F%2Fshop.example%2Forders%2Fx%3Fpaid%3D1" +
      "&cancel_url=https%3A%2F%2Fshop.example%2Fcheckout%2Fpay%2Fx%3Fcancelled%3D1&notify_url=https%3A%2F%2Fshop.example%2Fwebhooks%2Fpayfast" +
      "&name_first=Thandi&name_last=O%27Brien+%28n%C3%A9e+Nkosi%29&email_address=thandi%40example.com" +
      "&m_payment_id=6f1c1c1e-0000-4000-8000-000000000001&amount=433.33&item_name=Botanic+Bites+order+%231001&passphrase=jt7NOE43FZPn";
    expect(Object.fromEntries(fields).signature).toBe(md5(encoded));
  });

  it("leaves out blank fields", () => {
    const { fields } = buildPaymentForm(config, { ...payment, lastName: " " });
    expect(fields.some(([name]) => name === "name_last")).toBe(false);
  });
});

describe("payfastConfig", () => {
  it("refuses to take live payments without a passphrase", () => {
    const env = {
      PAYFAST_MODE: "live",
      PAYFAST_MERCHANT_ID: "1",
      PAYFAST_MERCHANT_KEY: "k",
      PAYFAST_PASSPHRASE: "",
    } as Env;
    expect(() => payfastConfig(env)).toThrow("PAYFAST_PASSPHRASE");
    expect(payfastConfig({ ...env, PAYFAST_MODE: "sandbox" }).host).toBe("sandbox.payfast.co.za");
  });
});

describe("verifyNotification", () => {
  const body = (overrides: Record<string, string> = {}, passphrase = config.passphrase) => {
    const values = {
      m_payment_id: payment.orderId,
      pf_payment_id: "1089250",
      payment_status: "COMPLETE",
      item_name: "Order #1001",
      item_description: "",
      amount_gross: "433.33",
      amount_fee: "-9.97",
      amount_net: "423.36",
      merchant_id: "10000100",
      ...overrides,
    };
    const text = new URLSearchParams(values).toString();
    return `${text}&signature=${md5(`${text}&passphrase=${passphrase}`)}`;
  };
  const valid = () => vi.fn(async () => new Response("VALID"));

  it("accepts a signed notification that Payfast confirms", async () => {
    const result = await verifyNotification(config, body(), valid());
    expect(result).toMatchObject({
      ok: true,
      notification: { orderId: payment.orderId, amountCents: 43333, feeCents: 997, status: "COMPLETE" },
    });
  });

  it("rejects a changed amount without asking Payfast", async () => {
    const fetcher = valid();
    const result = await verifyNotification(config, body().replace("433.33", "1.00"), fetcher);
    expect(result).toEqual({ ok: false, reason: "signature" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects the wrong passphrase, another merchant, and anything Payfast does not recognise", async () => {
    expect(await verifyNotification(config, body({}, "guess"), valid())).toEqual({ ok: false, reason: "signature" });
    expect(await verifyNotification(config, body({ merchant_id: "999" }), valid())).toEqual({
      ok: false,
      reason: "merchant",
    });
    const invalid = vi.fn(async () => new Response("INVALID"));
    expect(await verifyNotification(config, body(), invalid)).toEqual({
      ok: false,
      reason: "not confirmed by Payfast",
    });
  });

  it("throws when Payfast is unreachable, so the notification is retried", async () => {
    const down = vi.fn(async () => new Response("", { status: 503 }));
    await expect(verifyNotification(config, body(), down)).rejects.toThrow("503");
  });
});
