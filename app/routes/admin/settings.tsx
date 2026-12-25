import { data, Link } from "react-router";
import { z } from "zod";
import type { ActionResult } from "~/components/admin/action-toast";
import { PageHeader } from "~/components/admin/page-header";
import { HomepageForm, PickupForm, StoreForm } from "~/components/admin/settings-forms";
import { ShippingMethods } from "~/components/admin/settings-shipping";
import { type PendingInvite, Team, type TeamMember } from "~/components/admin/settings-team";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { requireOwner } from "~/lib/auth.server";
import { PROVINCES } from "~/lib/constants";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import type { Database } from "~/lib/database.types";
import { flushOutbox } from "~/lib/email/outbox.server";
import { parseMoney } from "~/lib/format";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { findAccount } from "~/lib/invites.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/settings";

type Result = ActionResult & { errors?: FieldErrors };

const SECTIONS = [
  { value: "store", label: "Store" },
  { value: "homepage", label: "Homepage" },
  { value: "delivery", label: "Delivery and pickup" },
  { value: "team", label: "Team" },
] as const;

export function meta() {
  return [{ title: "Settings | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db, user, staffRole } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const section = SECTIONS.find((s) => s.value === url.searchParams.get("section"))?.value ?? "store";
  const settings = must(await db.from("store_settings").select("*").single());

  const methods =
    section === "delivery" ? must(await db.from("shipping_methods").select("*").order("position").order("name")) : [];

  let team: TeamMember[] = [];
  let invites: PendingInvite[] = [];
  // Looking up emails needs the secret key, so only owners get the list.
  if (section === "team" && staffRole === "owner") {
    requireOwner(context);
    const staff = must(await db.from("staff").select("user_id, role"));
    const admin = createServiceClient(env).auth.admin;
    team = await Promise.all(
      staff.map(async (member) => ({
        user_id: member.user_id,
        role: member.role,
        email: (await admin.getUserById(member.user_id)).data.user?.email ?? "Unknown account",
        isYou: member.user_id === user?.id,
      })),
    );
    const pending = must(
      await db
        .from("staff_invites")
        .select("id, email, expires_at")
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at"),
    );
    invites = pending.map((invite) => ({ id: invite.id, email: String(invite.email), expiresAt: invite.expires_at }));
  }

  return {
    section,
    methods,
    team,
    invites,
    isOwner: staffRole === "owner",
    settings: { ...settings, social_links: (settings.social_links ?? {}) as Record<string, string> },
  };
}

const text = (max = 200) => z.string().trim().max(max).default("");
const email = z.union([z.literal(""), z.email("Enter a valid email address")]).default("");
const link = z
  .union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full link starting with https://" })])
  .default("");
const whole = (min: number, max: number) =>
  z.coerce
    .number("Enter a number")
    .int("Enter a whole number")
    .min(min, `Use ${min} or more`)
    .max(max, `Use ${max} or less`);
const readAmount = (value: string, ctx: z.RefinementCtx) => {
  const cents = parseMoney(value);
  if (cents !== null) return cents;
  ctx.addIssue({ code: "custom", message: "Enter an amount, for example 130" });
  return z.NEVER;
};
const amount = z.string().transform(readAmount);
const optionalAmount = z.string().transform((value, ctx) => (value.trim() ? readAmount(value, ctx) : null));

const schema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("store"),
    store_name: z.string().trim().min(1, "Enter your store name").max(100),
    tagline: text(),
    support_email: email,
    notification_email: email,
    phone: text(30),
    order_prefix: text(10),
    low_stock_threshold: whole(0, 1000),
    reservation_minutes: whole(15, 1440),
    instagram: link,
    facebook: link,
    tiktok: link,
    whatsapp: link,
  }),
  z.object({
    intent: z.literal("homepage"),
    announcement: text(200),
    hero_heading: text(120),
    hero_text: text(500),
    hero_image_path: text(500),
  }),
  z.object({
    intent: z.literal("pickup"),
    dispatch_note: text(500),
    pickup_name: text(),
    pickup_address: text(300),
    pickup_hours: text(300),
  }),
  z.object({
    intent: z.literal("method-save"),
    id: z.union([z.literal(""), z.uuid()]),
    name: z.string().trim().min(1, "Give it a name").max(100),
    description: text(300),
    kind: z.enum(["delivery", "pickup"]),
    price: amount,
    free_over: optionalAmount,
    provinces: z.preprocess(
      (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
      z.array(z.enum(PROVINCES)),
    ),
    tracking_url_template: link,
  }),
  z.object({ intent: z.literal("method-toggle"), id: z.uuid(), active: z.enum(["true", "false"]) }),
  z.object({ intent: z.literal("method-move"), id: z.uuid(), direction: z.enum(["-1", "1"]) }),
  z.object({
    intent: z.literal("staff-invite"),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  }),
  z.object({ intent: z.literal("invite-cancel"), id: z.uuid() }),
  z.object({ intent: z.literal("staff-remove"), user_id: z.uuid() }),
]);

export async function action({ request, context }: Route.ActionArgs) {
  requireOwner(context);
  const { db, user } = context.get(sessionContext);
  const { env, ctx } = context.get(cloudflareContext);
  const fail = (error: string) => data<Result>({ error }, { status: 400 });

  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) {
    const error = Object.values(parsed.errors)[0];
    return data<Result>({ errors: parsed.errors, error }, { status: 400 });
  }
  const input = parsed.data;
  const done = (error: { message: string } | null, message: string) =>
    error ? fail(error.message) : data<Result>({ message });
  const saveSettings = async (values: Database["public"]["Tables"]["store_settings"]["Update"], message: string) =>
    done((await db.from("store_settings").update(values).eq("id", true)).error, message);

  switch (input.intent) {
    case "store": {
      const { intent: _, instagram, facebook, tiktok, whatsapp, ...values } = input;
      const social_links = Object.fromEntries(
        Object.entries({ instagram, facebook, tiktok, whatsapp }).filter(([, value]) => value),
      );
      return saveSettings({ ...values, social_links }, "Store details saved");
    }
    case "homepage": {
      const { intent: _, hero_image_path, ...values } = input;
      return saveSettings({ ...values, hero_image_path: hero_image_path || null }, "Homepage saved");
    }
    case "pickup": {
      const { intent: _, ...values } = input;
      return saveSettings(values, "Pickup details saved");
    }
    case "method-save": {
      const { intent: _, id, price, free_over, ...values } = input;
      const row = { ...values, price_cents: price, free_over_cents: free_over };
      if (id) return done((await db.from("shipping_methods").update(row).eq("id", id)).error, "Method saved");
      const last = must(
        await db.from("shipping_methods").select("position").order("position", { ascending: false }).limit(1),
      );
      const position = (last[0]?.position ?? -1) + 1;
      return done((await db.from("shipping_methods").insert({ ...row, position })).error, "Method added");
    }
    case "method-toggle": {
      const is_active = input.active === "true";
      const { error } = await db.from("shipping_methods").update({ is_active }).eq("id", input.id);
      return done(error, is_active ? "Method turned on" : "Method turned off");
    }
    case "method-move": {
      const methods = must(await db.from("shipping_methods").select("id").order("position").order("name"));
      const from = methods.findIndex((method) => method.id === input.id);
      const to = from + Number(input.direction);
      if (from < 0 || !methods[to]) return fail("That method cannot move further.");
      [methods[from], methods[to]] = [methods[to], methods[from]];
      // Renumber everything, so equal positions from an import cannot get stuck.
      const results = await Promise.all(
        methods.map((method, position) => db.from("shipping_methods").update({ position }).eq("id", method.id)),
      );
      return done(results.find((result) => result.error)?.error ?? null, "Order updated");
    }
    case "staff-invite": {
      const service = createServiceClient(env);
      const automation = must(
        await db.from("email_automations").select("is_enabled").eq("key", "staff_invite").single(),
      );
      if (!automation.is_enabled) return fail("Turn on the Team invite email in Mailroom, under Automations, first.");
      const queue = async (payload: Record<string, string | boolean>, key: string) => {
        must(
          await service.rpc("queue_email", {
            p_key: "staff_invite",
            p_to: input.email,
            p_payload: payload,
            p_idempotency_key: key,
          }),
        );
        ctx.waitUntil(flushOutbox(env));
      };

      const account = await findAccount(env, input.email);
      if (account?.email_confirmed_at) {
        const inserted = await db.from("staff").insert({ user_id: account.id, role: "staff" });
        if (inserted.error?.code === "23505") return fail("They are already on the team.");
        if (inserted.error) return fail(inserted.error.message);
        await queue({ added: true }, `staff_invite:added:${account.id}:${Date.now()}`);
        return done(null, "They already had an account, so they are on the team now. We emailed them.");
      }
      // A fresh invite each time, which also stops any earlier link from working.
      const cleared = await db.from("staff_invites").delete().eq("email", input.email);
      if (cleared.error) return fail(cleared.error.message);
      const invite = must(await db.from("staff_invites").insert({ email: input.email }).select("id").single());
      await queue({ invite_id: invite.id }, `staff_invite:${invite.id}`);
      return done(null, "Invite sent");
    }
    case "invite-cancel":
      return done((await db.from("staff_invites").delete().eq("id", input.id)).error, "Invite cancelled");
    case "staff-remove": {
      if (input.user_id === user?.id) return fail("You cannot remove yourself.");
      return done((await db.from("staff").delete().eq("user_id", input.user_id)).error, "Removed from the team");
    }
  }
}

export default function SettingsPage({ loaderData }: Route.ComponentProps) {
  const { section, settings, methods, team, invites, isOwner } = loaderData;
  const readOnly = !isOwner;

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <nav aria-label="Settings sections" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex w-max min-w-full gap-1 border-b">
          {SECTIONS.map((item) => (
            <li key={item.value}>
              <Link
                to={`?section=${item.value}`}
                aria-current={item.value === section ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap",
                  item.value === section ? "border-brand font-bold" : "text-muted-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {readOnly && (
        <Alert className="mb-4">
          <AlertDescription>Only the store owner can change settings. You can look, not save.</AlertDescription>
        </Alert>
      )}

      {section === "store" && <StoreForm settings={settings} readOnly={readOnly} />}
      {section === "homepage" && <HomepageForm settings={settings} readOnly={readOnly} />}
      {section === "delivery" && (
        <div className="grid gap-6">
          <ShippingMethods methods={methods} readOnly={readOnly} />
          <PickupForm settings={settings} readOnly={readOnly} />
        </div>
      )}
      {section === "team" &&
        (readOnly ? (
          <p className="text-muted-foreground">The team list is visible to the owner.</p>
        ) : (
          <Team team={team} invites={invites} />
        ))}
    </div>
  );
}
