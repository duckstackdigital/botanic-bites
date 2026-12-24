import { z } from "zod";
import { cloudflareContext } from "~/lib/context.server";
import { verifySvix } from "~/lib/email/svix";
import { createServiceClient, type Db } from "~/lib/supabase.server";
import type { Route } from "./+types/resend";

const eventSchema = z.object({
  type: z.string(),
  created_at: z.string().optional(),
  data: z.object({
    email_id: z.string().optional(),
    to: z.array(z.string()).default([]),
    bounce: z.object({ type: z.string() }).partial().optional(),
  }),
});

type Event = z.infer<typeof eventSchema>;

export async function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const body = await request.text();
  if (!(await verifySvix(env.RESEND_WEBHOOK_SECRET, request.headers, body))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const parsed = eventSchema.safeParse(safeJson(body));
  if (!parsed.success) return new Response("Ignored");

  const db = createServiceClient(env);
  const id = request.headers.get("svix-id") as string;
  const seen = await db
    .from("email_events")
    .insert({ id, type: parsed.data.type, provider_id: parsed.data.data.email_id ?? null });
  if (seen.error) {
    // 23505: already handled.
    if (seen.error.code === "23505") return new Response("Already handled");
    throw new Error(seen.error.message);
  }
  try {
    await record(db, parsed.data);
  } catch (error) {
    // Forget the event so that Resend's retry is processed.
    await db.from("email_events").delete().eq("id", id);
    throw error;
  }
  return new Response("OK");
}

function safeJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

const COLUMNS = {
  "email.delivered": ["delivered_at"],
  "email.opened": ["opened_at"],
  // A click means it was opened, even when images were blocked.
  "email.clicked": ["clicked_at", "opened_at"],
  "email.bounced": ["bounced_at"],
  "email.complained": ["complained_at"],
} as const;

async function record(db: Db, event: Event) {
  const columns = COLUMNS[event.type as keyof typeof COLUMNS];
  if (!columns) return;
  const at = event.created_at ?? new Date().toISOString();
  const providerId = event.data.email_id;
  if (providerId) {
    for (const column of columns) {
      const { error } = await db
        .from("campaign_recipients")
        .update({ [column]: at } as Partial<Record<typeof column, string>>)
        .eq("provider_id", providerId)
        .is(column, null);
      if (error) throw new Error(error.message);
    }
  }

  const hardBounce = event.type === "email.bounced" && event.data.bounce?.type?.toLowerCase() === "permanent";
  if (!hardBounce && event.type !== "email.complained") return;
  for (const address of event.data.to) {
    // Addresses arrive as "name@host" or "Name <name@host>".
    const email = /<([^>]+)>/.exec(address)?.[1] ?? address;
    const update = db
      .from("subscribers")
      .update({ status: hardBounce ? "bounced" : "complained" })
      .eq("email", email);
    // A bounce must not overwrite someone's own choice to leave.
    const { error } = await (hardBounce ? update.in("status", ["pending", "subscribed"]) : update);
    if (error) throw new Error(error.message);
  }
}
