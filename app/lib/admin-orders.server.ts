import { z } from "zod";
import { parseMoney } from "~/lib/format";
import type { Db } from "~/lib/supabase.server";

export type OrderResult = {
  error?: string;
  message?: string;
  /** Set after shipping or readying, to show what to do next. */
  sent?: { intent: "ship" | "ready"; emailed: boolean };
};

const text = z.string().trim().max(500).default("");
// Switches submit "on" when checked and nothing when off.
const toggle = z
  .literal("on")
  .optional()
  .transform((value) => value === "on");
const tracking = {
  courier: text,
  tracking_number: text,
  tracking_url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full web link" })]),
};

export const orderActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("ship"), ...tracking }),
  z.object({ intent: z.literal("tracking"), ...tracking }),
  z.object({ intent: z.literal("ready") }),
  z.object({ intent: z.literal("delivered") }),
  z.object({ intent: z.literal("collected") }),
  z.object({ intent: z.literal("undelivered") }),
  z.object({ intent: z.literal("uncollected") }),
  z.object({ intent: z.literal("unfulfil") }),
  z.object({ intent: z.literal("paid"), reference: z.string().trim().min(1, "Enter the payment reference") }),
  z.object({ intent: z.literal("cancel"), reason: text, restock: toggle, notify: toggle }),
  z.object({
    intent: z.literal("refund"),
    amount: z.string().transform((value, ctx) => {
      const cents = parseMoney(value);
      if (cents) return cents;
      ctx.addIssue({ code: "custom", message: "Enter an amount, for example 129.50" });
      return z.NEVER;
    }),
    reason: text,
    restock: toggle,
  }),
  z.object({ intent: z.literal("note"), message: z.string().trim().min(1, "Write a note first").max(2000) }),
  z.object({ intent: z.literal("resolve") }),
]);

const PAYMENT_PROBLEMS: Record<string, string> = {
  amount_mismatch: "The amount does not match the order total.",
  already_paid: "This order was already paid.",
  duplicate: "That reference has already been used for this order.",
  order_not_found: "Order not found.",
};

const STEPS = {
  delivered: { status: "delivered", message: "Marked as delivered" },
  collected: { status: "delivered", message: "Marked as collected" },
  undelivered: { status: "shipped", message: "Marked as not delivered yet" },
  uncollected: { status: "ready_for_pickup", message: "Marked as not collected yet" },
  unfulfil: { status: "unfulfilled", message: "Moved back to To pack" },
} as const;

type Outcome = { result: OrderResult; email: boolean };

/** Every change goes through the order functions in the database; this only says what happened. */
export async function runOrderAction(
  db: Db,
  id: string,
  userId: string | undefined,
  input: z.infer<typeof orderActionSchema>,
): Promise<Outcome> {
  const done = (error: { message: string } | null, result: OrderResult, email = false): Outcome =>
    error ? { result: { error: error.message }, email: false } : { result, email };

  switch (input.intent) {
    case "ship":
    case "tracking": {
      const { data, error } = await db.rpc("set_fulfilment", {
        p_order_id: id,
        p_status: "shipped",
        p_courier: input.courier,
        p_tracking_number: input.tracking_number,
        p_tracking_url: input.tracking_url,
      });
      const emailed = data === true;
      const result: OrderResult =
        input.intent === "ship"
          ? { sent: { intent: "ship", emailed } }
          : { message: emailed ? "Tracking saved, customer emailed" : "Tracking saved" };
      return done(error, result, emailed);
    }
    case "ready": {
      const { data, error } = await db.rpc("set_fulfilment", { p_order_id: id, p_status: "ready_for_pickup" });
      return done(error, { sent: { intent: "ready", emailed: data === true } }, data === true);
    }
    case "delivered":
    case "collected":
    case "undelivered":
    case "uncollected":
    case "unfulfil": {
      const step = STEPS[input.intent];
      const { error } = await db.rpc("set_fulfilment", { p_order_id: id, p_status: step.status });
      // The care follow-up may be due at once, so let the outbox run.
      return done(error, { message: step.message }, true);
    }
    case "paid": {
      const { data, error } = await db.rpc("mark_order_paid", { p_order_id: id, p_reference: input.reference });
      const problem =
        error ?? (data === "confirmed" ? null : { message: PAYMENT_PROBLEMS[String(data)] ?? "Not marked" });
      return done(problem, { message: "Marked as paid" }, true);
    }
    case "cancel": {
      const { error } = await db.rpc("cancel_order", {
        p_order_id: id,
        p_reason: input.reason,
        p_restock: input.restock,
        p_notify: input.notify,
      });
      return done(error, { message: "Order cancelled" }, input.notify);
    }
    case "refund": {
      const { error } = await db.rpc("record_refund", {
        p_order_id: id,
        p_amount_cents: input.amount,
        p_reason: input.reason,
        p_restock: input.restock,
      });
      return done(error, { message: "Refund recorded" }, true);
    }
    case "note": {
      const { error } = await db
        .from("order_events")
        .insert({ order_id: id, kind: "note", message: input.message, actor_id: userId });
      return done(error, { message: "Note added" });
    }
    case "resolve": {
      const { error } = await db.from("orders").update({ needs_attention: null }).eq("id", id);
      return done(error, { message: "Marked as resolved" });
    }
  }
}
