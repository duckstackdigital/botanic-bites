import type { Quote } from "../cart";
import type { Database } from "../database.types";
import { formatMoney } from "../format";
import { inviteUrl } from "../invites.server";
import { createServiceClient, type Db, must } from "../supabase.server";
import { emailImageUrl, loadStore } from "./data.server";
import type { EmailStore, LineItem } from "./model";
import { renderEmail } from "./render";
import { QuotaError, quotaRetryAt, sendEmail } from "./resend.server";
import { buildAutomationEmail, isAutomationKey, type ProductData, type TemplateData } from "./templates";

type Row = Database["public"]["Tables"]["email_outbox"]["Row"];
type Automation = Database["public"]["Tables"]["email_automations"]["Row"];

const MAX_ROWS = 100;
const CLAIM_SIZE = 20;
const MAX_ATTEMPTS = 5;
const BLOCKED = ["unsubscribed", "bounced", "complained"];

/** Thrown when an email no longer makes sense to send. */
class Skip extends Error {}

type Job = {
  env: Env;
  db: Db;
  store: EmailStore;
  automations: Map<string, Automation>;
};

/** Sends queued automated emails. Says how many went out, and whether the Resend plan has run out. */
export async function flushOutbox(env: Env): Promise<{ sent: number; quotaReached: boolean }> {
  const db = createServiceClient(env);
  let job: Job | null = null;
  let sent = 0;
  for (let handled = 0; handled < MAX_ROWS; ) {
    const rows = must(await db.rpc("claim_outbox", { p_limit: Math.min(CLAIM_SIZE, MAX_ROWS - handled) }));
    if (rows.length === 0) break;
    handled += rows.length;
    job ??= {
      env,
      db,
      store: await loadStore(db),
      automations: new Map(must(await db.from("email_automations").select("*")).map((a) => [a.key, a])),
    };
    // One at a time: it keeps within Resend's rate limit and isolates failures.
    for (const [index, row] of rows.entries()) {
      try {
        if (await deliver(job, row)) sent++;
      } catch (error) {
        if (!(error instanceof QuotaError)) throw error;
        await postpone(db, rows.slice(index), error.message);
        return { sent, quotaReached: true };
      }
    }
  }
  return { sent, quotaReached: false };
}

/** Puts claimed emails back without counting an attempt, so that running out of quota never fails them. */
async function postpone(db: Db, rows: Row[], message: string) {
  const sendAfter = quotaRetryAt().toISOString();
  for (const row of rows) {
    const { error } = await db
      .from("email_outbox")
      .update({
        status: "queued",
        attempts: row.attempts - 1,
        send_after: sendAfter,
        last_error: message,
        locked_at: null,
      })
      .eq("id", row.id);
    if (error) console.error(`Could not update outbox row ${row.id}: ${error.message}`);
  }
}

async function deliver(job: Job, row: Row): Promise<boolean> {
  const update = async (values: Database["public"]["Tables"]["email_outbox"]["Update"]) => {
    const { error } = await job.db
      .from("email_outbox")
      .update({ locked_at: null, ...values })
      .eq("id", row.id);
    if (error) console.error(`Could not update outbox row ${row.id}: ${error.message}`);
  };
  try {
    const email = await compose(job, row);
    const providerId = await sendEmail(job.env, email, row.idempotency_key);
    await update({ status: "sent", provider_id: providerId, sent_at: new Date().toISOString(), last_error: null });
    return true;
  } catch (error) {
    if (error instanceof QuotaError) throw error;
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    if (error instanceof Skip) {
      await update({ status: "skipped", last_error: message });
    } else if (row.attempts >= MAX_ATTEMPTS) {
      console.error(`Email ${row.id} failed for good: ${message}`);
      await update({ status: "failed", last_error: message });
    } else {
      // 2, 4, 8 then 16 minutes.
      const sendAfter = new Date(Date.now() + 2 ** row.attempts * 60_000).toISOString();
      await update({ status: "queued", send_after: sendAfter, last_error: message });
    }
    return false;
  }
}

async function compose(job: Job, row: Row) {
  const { env, db, store } = job;
  const key = row.automation_key;
  const automation = job.automations.get(key);
  if (!automation || !isAutomationKey(key)) throw new Skip("Unknown automation");
  if (!automation.is_enabled) throw new Skip("This automation is switched off");

  const marketing = automation.category === "marketing";
  const subscriber = must(
    await db.from("subscribers").select("status, token, first_name").eq("email", row.to_email).limit(1),
  )[0];
  if (marketing && subscriber && BLOCKED.includes(subscriber.status)) throw new Skip(`Address is ${subscriber.status}`);

  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const data = await loadData(job, row, payload);
  data.firstName ||= String(payload.first_name ?? "") || subscriber?.first_name;

  const unsubscribeUrl = marketing
    ? `${env.SITE_URL}/unsubscribe?token=${subscriber?.token ?? (await createToken(db, row.to_email, data.firstName))}`
    : undefined;

  const { subject, model } = buildAutomationEmail({
    key,
    copy: {
      subject: automation.subject,
      heading: automation.heading,
      body: automation.body,
      discountCode: automation.discount_code as string | null,
    },
    data,
    store,
    siteUrl: env.SITE_URL,
  });
  return {
    to: row.to_email as string,
    subject,
    replyTo: data.message?.email ?? store.supportEmail,
    unsubscribeUrl,
    ...renderEmail(model, { siteUrl: env.SITE_URL, store, unsubscribeUrl }),
  };
}

/**
 * Customers who never subscribed still get an unsubscribe link: a "pending"
 * record holds their token without counting as consent to campaigns.
 */
async function createToken(db: Db, email: unknown, firstName = ""): Promise<string> {
  const address = String(email).toLowerCase();
  const { error } = await db
    .from("subscribers")
    .upsert(
      { email: address, first_name: firstName, status: "pending", source: "customer" },
      { onConflict: "email", ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  return must(await db.from("subscribers").select("token").eq("email", address).single()).token;
}

async function loadData(job: Job, row: Row, payload: Record<string, unknown>): Promise<TemplateData> {
  const { db } = job;
  switch (row.automation_key) {
    case "order_confirmation":
    case "order_shipped":
    case "order_ready_for_pickup":
    case "order_cancelled":
    case "order_refunded":
    case "staff_new_order":
      return {
        ...(await loadOrder(job, String(payload.order_id ?? ""))),
        refundCents: Number(payload.refund_cents ?? 0),
      };
    case "care_follow_up": {
      const data = await loadOrder(job, String(payload.order_id ?? ""));
      if (data.cancelled) throw new Skip("The order was cancelled");
      return { ...data, careGuides: await loadCareGuides(job, data.productIds) };
    }
    case "confirm_subscription": {
      const token = String(payload.token ?? "");
      const found = must(await db.from("subscribers").select("status").eq("token", token).limit(1))[0];
      if (found?.status !== "pending") throw new Skip("Nothing left to confirm");
      return { confirmToken: token };
    }
    case "staff_new_message": {
      const id = String(payload.message_id ?? "");
      const found = must(await db.from("contact_messages").select("*").eq("id", id).limit(1))[0];
      if (!found) throw new Skip("The message no longer exists");
      return { message: { name: found.name, email: String(found.email), phone: found.phone, text: found.message } };
    }
    case "staff_invite": {
      // Someone who already had an account is added straight away, and only needs telling.
      if (payload.added) return { invite: { url: `${job.env.SITE_URL}/login?next=/admin`, isNew: false } };
      const id = String(payload.invite_id ?? "");
      const found = must(await db.from("staff_invites").select("accepted_at, expires_at").eq("id", id).limit(1))[0];
      if (!found || found.accepted_at || new Date(found.expires_at) < new Date()) {
        throw new Skip("The invite can no longer be used");
      }
      return { invite: { url: await inviteUrl(job.env, id), isNew: true } };
    }
    case "back_in_stock":
      return { product: await loadVariant(job, String(payload.variant_id ?? ""), true) };
    case "staff_low_stock":
      return { product: await loadVariant(job, String(payload.variant_id ?? ""), false) };
    case "abandoned_cart":
      return loadCart(job, row, String(payload.cart_id ?? ""));
    default:
      return {};
  }
}

async function loadOrder({ env, db }: Job, orderId: string) {
  const order = must(await db.from("orders").select("*, order_items(*)").eq("id", orderId).limit(1))[0];
  if (!order) throw new Skip("The order no longer exists");
  const address = (order.shipping_address ?? {}) as Record<string, string | undefined>;
  const name = `${order.first_name} ${order.last_name}`.trim();
  const items: LineItem[] = order.order_items.map((item) => ({
    title: item.title,
    detail: [item.variant_title === "Default" ? "" : item.variant_title, `× ${item.quantity}`]
      .filter(Boolean)
      .join(" "),
    price: formatMoney(item.unit_price_cents * item.quantity),
    imageUrl: item.image_path ? emailImageUrl(env, item.image_path, 160) : null,
  }));
  return {
    firstName: order.first_name,
    cancelled: Boolean(order.cancelled_at),
    productIds: order.order_items.flatMap((item) => item.product_id ?? []),
    order: {
      id: order.id,
      accessToken: order.access_token,
      number: order.number,
      customerName: name,
      customerEmail: order.email as string,
      items,
      subtotalCents: order.subtotal_cents,
      discountCents: order.discount_cents,
      discountLabel: order.discount_label,
      shippingCents: order.shipping_cents,
      totalCents: order.total_cents,
      shippingName: order.shipping_name,
      isPickup: order.shipping_kind === "pickup",
      address: [
        name,
        address.line1,
        address.line2,
        [address.suburb, address.city].filter(Boolean).join(", "),
        [address.province, address.postal_code].filter(Boolean).join(" "),
      ].filter((line): line is string => Boolean(line)),
      note: order.customer_note,
      courier: order.courier,
      trackingNumber: order.tracking_number,
      trackingUrl: order.tracking_url,
      cancelReason: order.cancel_reason,
    },
  };
}

async function loadCareGuides({ env, db }: Job, productIds: string[]) {
  if (productIds.length === 0) return [];
  const products = must(await db.from("products").select("care_guide_handle").in("id", productIds));
  const handles = [...new Set(products.flatMap((p) => p.care_guide_handle || []))];
  if (handles.length === 0) return [];
  const guides = must(
    await db.from("pages").select("handle, title").eq("kind", "guide").eq("is_published", true).in("handle", handles),
  );
  return guides.map((guide) => ({ title: guide.title, url: `${env.SITE_URL}/care-guides/${guide.handle}` }));
}

async function loadVariant({ env, db }: Job, variantId: string, mustBeLive: boolean): Promise<ProductData> {
  const variant = must(
    await db
      .from("product_variants")
      .select("*, products!inner(id, handle, title, status, product_images(path, position, variant_id))")
      .eq("id", variantId)
      .limit(1),
  )[0];
  if (!variant) throw new Skip("The product no longer exists");
  const product = variant.products;
  if (mustBeLive && !["active", "unlisted"].includes(product.status)) throw new Skip("The product is not on sale");
  const images = [...product.product_images].sort((a, b) => a.position - b.position);
  const photo = images.find((image) => image.variant_id === variant.id) ?? images[0];
  const was = variant.compare_at_price_cents ?? 0;
  const option = variant.title === "Default" ? "" : ` (${variant.title})`;
  return {
    productId: product.id,
    variantId: variant.id,
    handle: product.handle,
    title: `${product.title}${option}`,
    url: `${env.SITE_URL}/products/${product.handle}?variant=${variant.id}`,
    imageUrl: photo ? emailImageUrl(env, photo.path, 1072) : null,
    price: formatMoney(variant.price_cents),
    wasPrice: was > variant.price_cents ? formatMoney(was) : undefined,
    available: Math.max(variant.stock_on_hand - variant.stock_reserved, 0),
  };
}

async function loadCart({ env, db }: Job, row: Row, cartId: string): Promise<TemplateData> {
  const cart = must(await db.from("carts").select("id, first_name, updated_at").eq("id", cartId).limit(1))[0];
  if (!cart) throw new Skip("The cart no longer exists");
  // Either timestamp can be the later one, so anything bought since the earlier of them counts.
  const [since] = [cart.updated_at, row.created_at].sort();
  const bought = must(await db.from("orders").select("id").eq("email", row.to_email).gt("paid_at", since).limit(1));
  if (bought.length > 0) throw new Skip("They have ordered since");
  const quote = must(await db.rpc("quote_cart", { p_cart_id: cartId })) as unknown as Quote;
  const lines = quote.lines.filter((line) => line.purchasable);
  if (lines.length === 0) throw new Skip("The cart is empty or sold out");
  return {
    firstName: cart.first_name,
    cart: {
      id: cart.id,
      subtotalCents: lines.reduce((sum, line) => sum + line.subtotal_cents, 0),
      items: lines.map((line) => ({
        title: line.title,
        detail: [line.variant_title === "Default" ? "" : line.variant_title, `× ${line.quantity}`]
          .filter(Boolean)
          .join(" "),
        price: formatMoney(line.subtotal_cents),
        imageUrl: line.image_path ? emailImageUrl(env, line.image_path, 160) : null,
      })),
    },
  };
}
