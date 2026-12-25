import { describe, expect, it, vi } from "vitest";
import { flushOutbox } from "../app/lib/email/outbox.server";

const updates: Record<string, unknown>[] = [];
const rows = ["a", "b", "c"].map((id) => ({
  id,
  automation_key: "order_confirmation",
  attempts: 5,
  to_email: "sam@shop.example",
  idempotency_key: id,
  payload: {},
}));
const claim = vi.fn(async () => ({ data: rows, error: null }));

// The queue, with everything around sending stubbed out.
vi.mock("../app/lib/supabase.server", () => ({
  must: (result: { data: unknown }) => result.data,
  createServiceClient: () => ({
    rpc: claim,
    from: (table: string) => {
      const found = table === "orders" ? [{ order_items: [], first_name: "Sam", last_name: "" }] : [];
      const query = {
        select: () =>
          table === "email_automations" ? { data: [{ key: "order_confirmation", is_enabled: true }] } : query,
        eq: () => query,
        limit: () => ({ data: found }),
        update: (values: Record<string, unknown>) => ({
          eq: async (_: string, id: string) => {
            updates.push({ id, ...values });
            return { error: null };
          },
        }),
      };
      return query;
    },
  }),
}));
vi.mock("../app/lib/email/data.server", () => ({ emailImageUrl: () => "", loadStore: async () => ({}) }));
vi.mock("../app/lib/email/render", () => ({ renderEmail: () => ({ html: "", text: "" }) }));
vi.mock("../app/lib/email/templates", () => ({
  isAutomationKey: () => true,
  buildAutomationEmail: () => ({ subject: "Your order", model: {} }),
}));

describe("flushOutbox when the Resend allowance runs out", () => {
  it("keeps every claimed email queued without using up an attempt", async () => {
    vi.stubGlobal("fetch", async () => new Response('{"name":"daily_quota_exceeded"}', { status: 429 }));

    const result = await flushOutbox({ RESEND_API_KEY: "re_test", EMAIL_FROM: "a@shop.example" } as unknown as Env);

    expect(result).toEqual({ sent: 0, quotaReached: true });
    expect(claim).toHaveBeenCalledTimes(1);
    expect(updates.map(({ id, status, attempts }) => ({ id, status, attempts }))).toEqual(
      ["a", "b", "c"].map((id) => ({ id, status: "queued", attempts: 4 })),
    );
    vi.unstubAllGlobals();
  });
});
