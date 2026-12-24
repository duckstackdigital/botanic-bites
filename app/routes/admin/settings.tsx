import type { ReactNode } from "react";
import { data, Link, useFetcher } from "react-router";
import { z } from "zod";
import { ImageUpload } from "~/components/admin/image-upload";
import { useResultToast } from "~/components/admin/order-toast";
import { PageHeader } from "~/components/admin/page-header";
import { ShippingMethods } from "~/components/admin/settings-shipping";
import { Team, type TeamMember } from "~/components/admin/settings-team";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { requireOwner } from "~/lib/auth.server";
import { PROVINCES } from "~/lib/constants";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import type { Database } from "~/lib/database.types";
import { parseMoney } from "~/lib/format";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/settings";

type Result = { ok?: string; error?: string; errors?: FieldErrors };

const SECTIONS = [
  { value: "store", label: "Store" },
  { value: "homepage", label: "Homepage" },
  { value: "delivery", label: "Delivery and pickup" },
  { value: "team", label: "Team" },
] as const;
const SOCIALS = ["instagram", "facebook", "tiktok", "whatsapp"] as const;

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
  }

  return {
    section,
    methods,
    team,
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
const amount = z.string().transform((value, ctx) => {
  const cents = parseMoney(value);
  if (cents !== null) return cents;
  ctx.addIssue({ code: "custom", message: "Enter an amount, for example 130" });
  return z.NEVER;
});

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
    free_over: z.union([z.literal("").transform(() => null), amount]),
    provinces: z.preprocess(
      (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
      z.array(z.enum(PROVINCES)),
    ),
    tracking_url_template: link,
  }),
  z.object({ intent: z.literal("method-toggle"), id: z.uuid(), active: z.enum(["true", "false"]) }),
  z.object({ intent: z.literal("method-move"), id: z.uuid(), direction: z.enum(["-1", "1"]) }),
  z.object({ intent: z.literal("staff-add"), email: z.email("Enter a valid email address") }),
  z.object({ intent: z.literal("staff-remove"), user_id: z.uuid() }),
]);

export async function action({ request, context }: Route.ActionArgs) {
  requireOwner(context);
  const { db, user } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const fail = (error: string) => data<Result>({ error }, { status: 400 });

  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) {
    const error = Object.values(parsed.errors)[0];
    return data<Result>({ errors: parsed.errors, error }, { status: 400 });
  }
  const input = parsed.data;
  const done = (error: { message: string } | null, ok: string) => (error ? fail(error.message) : data<Result>({ ok }));
  const saveSettings = async (values: Database["public"]["Tables"]["store_settings"]["Update"], ok: string) =>
    done((await db.from("store_settings").update(values).eq("id", true)).error, ok);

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
    case "staff-add": {
      const admin = createServiceClient(env).auth.admin;
      const wanted = input.email.toLowerCase();
      for (let page = 1; ; page++) {
        const { data: list, error } = await admin.listUsers({ page, perPage: 200 });
        if (error) return fail(error.message);
        const found = list.users.find((account) => account.email?.toLowerCase() === wanted);
        if (found) {
          // An unconfirmed account could have been registered by anyone using this address.
          if (!found.email_confirmed_at) return fail("They need to confirm their email address first.");
          const inserted = await db.from("staff").insert({ user_id: found.id, role: "staff" });
          if (inserted.error?.code === "23505") return fail("They are already on the team.");
          return done(inserted.error, "Added to the team");
        }
        if (list.users.length < 200) return fail("No account uses that email. Ask them to register on the shop first.");
      }
    }
    case "staff-remove": {
      if (input.user_id === user?.id) return fail("You cannot remove yourself.");
      return done((await db.from("staff").delete().eq("user_id", input.user_id)).error, "Removed from the team");
    }
  }
}

type Settings = Route.ComponentProps["loaderData"]["settings"];

function SettingsForm({
  intent,
  submit,
  readOnly,
  children,
}: {
  intent: string;
  submit: string;
  readOnly: boolean;
  children: (errors: FieldErrors) => ReactNode;
}) {
  const fetcher = useFetcher<Result>();
  useResultToast(fetcher.data);
  return (
    <fetcher.Form method="post" className="bg-card rounded-lg border p-4">
      <input type="hidden" name="intent" value={intent} />
      <fieldset disabled={readOnly} className="grid min-w-0 gap-4">
        {children(fetcher.data?.errors ?? {})}
        {!readOnly && (
          <SubmitButton fetcher={fetcher} className="sm:justify-self-start">
            {submit}
          </SubmitButton>
        )}
      </fieldset>
    </fetcher.Form>
  );
}

function StoreForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="store" submit="Save store details" readOnly={readOnly}>
      {(errors) => {
        const field = (name: keyof Settings & string) => ({
          name,
          defaultValue: String(settings[name] ?? ""),
          error: errors[name],
        });
        return (
          <>
            <FormField label="Store name" required {...field("store_name")} />
            <FormField label="Tagline" {...field("tagline")} />
            <FormField label="Support email" type="email" hint="Customers see this." {...field("support_email")} />
            <FormField
              label="Alert email"
              type="email"
              hint="New order and low stock alerts. Uses the support email when empty."
              {...field("notification_email")}
            />
            <FormField label="Phone" type="tel" {...field("phone")} />
            <FormField label="Order number prefix" hint="Shown before order numbers." {...field("order_prefix")} />
            <FormField
              label="Low stock level"
              type="number"
              inputMode="numeric"
              min={0}
              required
              hint="Plants at or below this count show as running low."
              {...field("low_stock_threshold")}
            />
            <FormField
              label="Minutes to hold stock at checkout"
              type="number"
              inputMode="numeric"
              min={15}
              max={1440}
              required
              hint="Unpaid orders are released after this long."
              {...field("reservation_minutes")}
            />
            <h2 className="mt-2 text-lg font-medium">Social links</h2>
            {SOCIALS.map((network) => (
              <FormField
                key={network}
                label={
                  { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp" }[network]
                }
                name={network}
                type="url"
                placeholder={network === "whatsapp" ? "https://wa.me/27821234567" : "https://"}
                defaultValue={settings.social_links[network] ?? ""}
                error={errors[network]}
              />
            ))}
          </>
        );
      }}
    </SettingsForm>
  );
}

function HomepageForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="homepage" submit="Save homepage" readOnly={readOnly}>
      {(errors) => (
        <>
          <FormField
            label="Announcement bar"
            name="announcement"
            defaultValue={settings.announcement}
            hint="Leave empty to hide it."
            error={errors.announcement}
          />
          <FormField
            label="Heading"
            name="hero_heading"
            defaultValue={settings.hero_heading}
            error={errors.hero_heading}
          />
          <FormField
            label="Text under the heading"
            name="hero_text"
            multiline
            rows={3}
            defaultValue={settings.hero_text}
            error={errors.hero_text}
          />
          <ImageUpload
            label="Main photo"
            name="hero_image_path"
            folder="store"
            defaultValue={settings.hero_image_path}
          />
        </>
      )}
    </SettingsForm>
  );
}

function PickupForm({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  return (
    <SettingsForm intent="pickup" submit="Save pickup details" readOnly={readOnly}>
      {(errors) => (
        <>
          <FormField
            label="Dispatch note"
            name="dispatch_note"
            multiline
            rows={2}
            defaultValue={settings.dispatch_note}
            hint="Tells customers when orders go out."
            error={errors.dispatch_note}
          />
          <FormField label="Pickup place" name="pickup_name" defaultValue={settings.pickup_name} />
          <FormField
            label="Pickup address"
            name="pickup_address"
            multiline
            rows={2}
            defaultValue={settings.pickup_address}
          />
          <FormField label="Pickup hours" name="pickup_hours" defaultValue={settings.pickup_hours} />
        </>
      )}
    </SettingsForm>
  );
}

export default function SettingsPage({ loaderData }: Route.ComponentProps) {
  const { section, settings, methods, team, isOwner } = loaderData;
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
          <Team team={team} readOnly={readOnly} />
        ))}
    </div>
  );
}
