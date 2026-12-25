/** A thin client for the two Resend endpoints the shop uses. */

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Set on marketing mail: adds the one-click unsubscribe headers. */
  unsubscribeUrl?: string;
};

// Resend takes up to 100, but the free plan allows 100 a day: a smaller batch still fits after some order emails.
export const BATCH_SIZE = 50;

/** The plan's daily or monthly allowance is used up. The email is fine and only has to wait. */
export class QuotaError extends Error {}

/** When to try again: in an hour (the plan may have been upgraded), or at midnight UTC when the day's allowance resets. */
export function quotaRetryAt(now = new Date()): Date {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Date(Math.min(now.getTime() + 60 * 60_000, midnight));
}

const isLogOnly = (env: Env) => !env.RESEND_API_KEY || env.RESEND_API_KEY === "log";

function payload(env: Env, email: OutgoingEmail) {
  return {
    from: env.EMAIL_FROM,
    to: [email.to],
    subject: email.subject,
    html: email.html,
    text: email.text,
    reply_to: email.replyTo || undefined,
    headers: email.unsubscribeUrl
      ? {
          "List-Unsubscribe": `<${email.unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined,
  };
}

function logOnly(email: OutgoingEmail): string {
  console.log(`[email] to=${email.to} subject=${JSON.stringify(email.subject)} (not sent, RESEND_API_KEY is "log")`);
  return `log_${crypto.randomUUID()}`;
}

/** Returns null when Resend says this idempotency key was already used for an earlier version of the email. */
async function post<T>(env: Env, path: string, body: unknown, idempotencyKey: string): Promise<T | null> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`https://api.resend.com${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey.slice(0, 256),
      },
      body: JSON.stringify(body),
    });
    if (response.ok) return (await response.json()) as T;
    const detail = await response.text();
    if (response.status === 429 && /(daily|monthly)_quota_exceeded/.test(detail)) {
      throw new QuotaError(`Resend ${response.status}: ${detail.slice(0, 300)}`);
    }
    // Resend limits requests per second, so wait once before giving up.
    if (response.status === 429 && attempt === 0) {
      const seconds = Number(response.headers.get("retry-after")) || 1;
      await new Promise((resolve) => setTimeout(resolve, Math.min(seconds, 3) * 1000));
      continue;
    }
    if (response.status === 409 && detail.includes("invalid_idempotent_request")) return null;
    throw new Error(`Resend ${response.status}: ${detail.slice(0, 300)}`);
  }
}

export async function sendEmail(env: Env, email: OutgoingEmail, idempotencyKey: string): Promise<string | null> {
  if (isLogOnly(env)) return logOnly(email);
  const result = await post<{ id: string }>(env, "/emails", payload(env, email), idempotencyKey);
  return result?.id ?? null;
}

/** Up to 100 emails in one request. Ids come back in the order given. */
export async function sendBatch(env: Env, emails: OutgoingEmail[], idempotencyKey: string): Promise<(string | null)[]> {
  if (isLogOnly(env)) return emails.map(logOnly);
  const body = emails.map((email) => payload(env, email));
  const result = await post<{ data: { id: string }[] }>(env, "/emails/batch", body, idempotencyKey);
  return emails.map((_, index) => result?.data[index]?.id ?? null);
}
