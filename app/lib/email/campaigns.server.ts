import type { Database } from "../database.types";
import { createServiceClient, type Db, must } from "../supabase.server";
import { type CampaignDraft, readAudience, readBlocks } from "./blocks";
import { buildCampaignEmail, NAME_MARKER, personalise, TOKEN_MARKER } from "./campaign-email";
import { emailImageUrl, loadProductTiles, loadStore } from "./data.server";
import { renderEmail } from "./render";
import { BATCH_SIZE, type OutgoingEmail, QuotaError, sendBatch, sendEmail } from "./resend.server";
import { cleanName } from "./text";

type CampaignRow = Database["public"]["Tables"]["campaigns"]["Row"];
type Claimed = { recipient_id: string; campaign_id: string; email: string; first_name: string; token: string };

const MAX_BATCHES = 5;
const MAX_ATTEMPTS = 3;

export function toDraft(row: CampaignRow): CampaignDraft {
  return {
    name: row.name,
    subject: row.subject,
    preheader: row.preheader,
    audience: readAudience(row.audience),
    blocks: readBlocks(row.blocks),
  };
}

/** Loads everything a campaign needs once, then renders it as often as asked. */
async function prepare(env: Env, db: Db, draft: CampaignDraft) {
  const ids = draft.blocks.flatMap((block) => (block.type === "products" ? block.productIds : []));
  const [store, products] = await Promise.all([loadStore(db), loadProductTiles(env, db, ids)]);
  return (firstName: string, unsubscribeUrl: string) => {
    const { subject, model } = buildCampaignEmail(draft, {
      siteUrl: env.SITE_URL,
      products,
      imageUrl: (path) => emailImageUrl(env, path, 1072),
      firstName,
    });
    return {
      subject,
      replyTo: store.supportEmail,
      ...renderEmail(model, { siteUrl: env.SITE_URL, store, unsubscribeUrl }),
    };
  };
}

/** The exact email a recipient would get, for the editor's preview and test sends. */
export async function renderCampaign(env: Env, db: Db, draft: CampaignDraft, firstName = "") {
  const render = await prepare(env, db, draft);
  return render(cleanName(firstName), `${env.SITE_URL}/unsubscribe`);
}

export async function sendCampaignTest(env: Env, db: Db, draft: CampaignDraft, to: string): Promise<void> {
  const email = await renderCampaign(env, db, draft);
  await sendEmail(env, { ...email, to, subject: `[Test] ${email.subject}` }, `test:${crypto.randomUUID()}`);
}

/** Sends the next batches of any campaign that is in progress. */
export async function sendCampaignBatches(env: Env): Promise<number> {
  const db = createServiceClient(env);
  const cache = new Map<string, Awaited<ReturnType<typeof prepareForSend>>>();
  let sent = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const claimed = must(await db.rpc("claim_campaign_batch", { p_limit: BATCH_SIZE })) as Claimed[];
    if (claimed.length === 0) break;
    const campaignId = claimed[0].campaign_id;
    try {
      let build = cache.get(campaignId);
      if (!build) {
        build = await prepareForSend(env, db, campaignId);
        cache.set(campaignId, build);
      }
      const emails = claimed.map(build);
      const ids = await sendBatch(env, emails, await batchKey(campaignId, claimed));
      await markSent(db, claimed, ids);
      sent += claimed.length;
    } catch (error) {
      console.error(`Campaign ${campaignId} batch failed`, error);
      const message = error instanceof Error ? error.message : String(error);
      await requeue(db, claimed, message, error instanceof QuotaError);
      // Wait for the next run rather than burning every attempt within seconds.
      break;
    }
  }
  return sent;
}

async function prepareForSend(env: Env, db: Db, campaignId: string) {
  const row = must(await db.from("campaigns").select("*").eq("id", campaignId).single());
  const draft = toDraft(row);
  if (draft.blocks.length === 0) throw new Error("This campaign has no content that can be read");
  const render = await prepare(env, db, draft);
  const unsubscribeUrl = `${env.SITE_URL}/unsubscribe?token=${TOKEN_MARKER}`;
  // Two versions, so the wording still reads properly for people with no name on record.
  const named = render(NAME_MARKER, unsubscribeUrl);
  const unnamed = render("", unsubscribeUrl);

  return (recipient: Claimed): OutgoingEmail => {
    const firstName = cleanName(recipient.first_name);
    const template = firstName ? named : unnamed;
    const values = { firstName, token: recipient.token };
    return {
      to: recipient.email,
      replyTo: template.replyTo,
      subject: personalise(template.subject, values, false),
      html: personalise(template.html, values, true),
      text: personalise(template.text, values, false),
      unsubscribeUrl: personalise(unsubscribeUrl, values, false),
    };
  };
}

/** The same people in the same batch get the same key, so a crash cannot send them twice. */
async function batchKey(campaignId: string, claimed: Claimed[]): Promise<string> {
  const ids = claimed.map((r) => r.recipient_id).join(",");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ids));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `campaign:${campaignId}:${hex}`;
}

// One upsert per batch: a write per recipient would exceed the Worker's request limit.
async function markSent(db: Db, claimed: Claimed[], ids: (string | null)[]) {
  const sentAt = new Date().toISOString();
  const { error } = await db.from("campaign_recipients").upsert(
    claimed.map((recipient, index) => ({
      id: recipient.recipient_id,
      campaign_id: recipient.campaign_id,
      email: recipient.email,
      status: "sent",
      provider_id: ids[index],
      sent_at: sentAt,
      locked_at: null,
      last_error: null,
    })),
  );
  if (error) throw new Error(error.message);
}

async function requeue(db: Db, claimed: Claimed[], message: string, outOfQuota: boolean) {
  const ids = claimed.map((r) => r.recipient_id);
  const values = { locked_at: null, last_error: message.slice(0, 500) };
  // Running out of quota is not the recipient's failure, so the campaign waits however long it takes.
  if (outOfQuota) {
    const { error } = await db
      .from("campaign_recipients")
      .update({ ...values, status: "queued", attempts: 0 })
      .in("id", ids);
    if (error) console.error(`Could not requeue recipients: ${error.message}`);
    return;
  }
  const failed = await db
    .from("campaign_recipients")
    .update({ ...values, status: "failed" })
    .in("id", ids)
    .gte("attempts", MAX_ATTEMPTS);
  const queued = await db
    .from("campaign_recipients")
    .update({ ...values, status: "queued" })
    .in("id", ids)
    .lt("attempts", MAX_ATTEMPTS);
  const error = failed.error ?? queued.error;
  if (error) console.error(`Could not requeue recipients: ${error.message}`);
}
