import { createHash, timingSafeEqual } from "node:crypto";

// https://developers.payfast.co.za/docs#step_1_form_fields

type PayfastConfig = { host: string; merchantId: string; merchantKey: string; passphrase: string };

export function payfastConfig(env: Env): PayfastConfig {
  if (env.PAYFAST_MODE === "live" && !env.PAYFAST_PASSPHRASE) {
    throw new Error("PAYFAST_PASSPHRASE is required for live payments");
  }
  return {
    host: env.PAYFAST_MODE === "live" ? "www.payfast.co.za" : "sandbox.payfast.co.za",
    merchantId: env.PAYFAST_MERCHANT_ID,
    merchantKey: env.PAYFAST_MERCHANT_KEY,
    passphrase: env.PAYFAST_PASSPHRASE ?? "",
  };
}

/** PHP's urlencode(): Payfast rebuilds the signature with it, so the output must match byte for byte. */
function phpUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, "+");
}

function sign(paramString: string, passphrase: string): string {
  const input = passphrase ? `${paramString}&passphrase=${phpUrlEncode(passphrase.trim())}` : paramString;
  return createHash("md5").update(input).digest("hex");
}

export type PaymentRequest = {
  orderId: string;
  orderName: string;
  totalCents: number;
  email: string;
  firstName: string;
  lastName: string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
};

/** Fields for the form that sends the shopper to Payfast. Order matters for the signature. */
export function buildPaymentForm(
  config: PayfastConfig,
  payment: PaymentRequest,
): { action: string; fields: [string, string][] } {
  const fields: [string, string][] = (
    [
      ["merchant_id", config.merchantId],
      ["merchant_key", config.merchantKey],
      ["return_url", payment.returnUrl],
      ["cancel_url", payment.cancelUrl],
      ["notify_url", payment.notifyUrl],
      ["name_first", payment.firstName.slice(0, 100)],
      ["name_last", payment.lastName.slice(0, 100)],
      ["email_address", payment.email.slice(0, 100)],
      ["m_payment_id", payment.orderId],
      ["amount", (payment.totalCents / 100).toFixed(2)],
      ["item_name", payment.orderName.slice(0, 100)],
    ] satisfies [string, string][]
  )
    .map(([name, value]): [string, string] => [name, value.trim()])
    .filter(([, value]) => value !== "");
  const action = `https://${config.host}/eng/process`;
  // Payfast's shared sandbox account rejects every signature, so testing without your own sandbox account goes unsigned.
  if (!config.passphrase) return { action, fields };
  const paramString = fields.map(([name, value]) => `${name}=${phpUrlEncode(value)}`).join("&");
  return { action, fields: [...fields, ["signature", sign(paramString, config.passphrase)]] };
}

export type PaymentNotification = {
  orderId: string;
  paymentId: string;
  status: string;
  amountCents: number;
  feeCents: number;
  raw: Record<string, string>;
};

/**
 * Verifies an instant transaction notification: signature, merchant, and
 * Payfast's own confirmation that it sent this data. The amount is checked
 * against the order by confirm_payment() in the database.
 */
export async function verifyNotification(
  config: PayfastConfig,
  body: string,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true; notification: PaymentNotification } | { ok: false; reason: string }> {
  const params = new URLSearchParams(body);
  const raw = Object.fromEntries(params);
  const pairs: string[] = [];
  for (const [name, value] of params) {
    if (name === "signature") break;
    pairs.push(`${name}=${phpUrlEncode(value)}`);
  }
  const paramString = pairs.join("&");

  const expected = Buffer.from(sign(paramString, config.passphrase));
  const received = Buffer.from(raw.signature ?? "");
  if (expected.length !== received.length || !timingSafeEqual(expected, received))
    return { ok: false, reason: "signature" };
  if (raw.merchant_id !== config.merchantId) return { ok: false, reason: "merchant" };

  const response = await fetcher(`https://${config.host}/eng/query/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: paramString,
  });
  if (!response.ok) throw new Error(`Payfast validation returned ${response.status}`);
  if ((await response.text()).trim() !== "VALID") return { ok: false, reason: "not confirmed by Payfast" };

  return {
    ok: true,
    notification: {
      orderId: raw.m_payment_id ?? "",
      paymentId: raw.pf_payment_id ?? "",
      status: raw.payment_status ?? "",
      amountCents: Math.round(Number(raw.amount_gross ?? 0) * 100),
      feeCents: Math.abs(Math.round(Number(raw.amount_fee ?? 0) * 100)),
      raw,
    },
  };
}
