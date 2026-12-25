import { afterEach, describe, expect, it, vi } from "vitest";
import { QuotaError, quotaRetryAt, sendEmail } from "../app/lib/email/resend.server";

const env = { RESEND_API_KEY: "re_test", EMAIL_FROM: "Shop <hello@shop.example>" } as unknown as Env;
const email = { to: "sam@shop.example", subject: "Hello", html: "<p>Hi</p>", text: "Hi" };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("sendEmail", () => {
  it("raises a QuotaError when the day's allowance is used up, without retrying", async () => {
    const request = vi.fn(async () => reply(429, { name: "daily_quota_exceeded" }));
    vi.stubGlobal("fetch", request);
    await expect(sendEmail(env, email, "key")).rejects.toBeInstanceOf(QuotaError);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("treats any other refusal as an ordinary failure", async () => {
    vi.stubGlobal("fetch", async () => reply(422, { name: "validation_error" }));
    const error = await sendEmail(env, email, "key").catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(QuotaError);
  });
});

describe("quotaRetryAt", () => {
  it("tries again in an hour", () => {
    expect(quotaRetryAt(new Date("2026-12-25T10:00:00Z")).toISOString()).toBe("2026-12-25T11:00:00.000Z");
  });

  it("does not wait past midnight UTC, when the allowance resets", () => {
    expect(quotaRetryAt(new Date("2026-12-25T23:30:00Z")).toISOString()).toBe("2026-12-26T00:00:00.000Z");
  });
});
