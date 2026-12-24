import { createServiceClient, must } from "./supabase.server";

const PUBLIC_COLUMNS =
  "store_name, tagline, support_email, phone, announcement, hero_heading, hero_text, hero_image_path, order_prefix, pickup_name, pickup_address, pickup_hours, dispatch_note, social_links";

/** Store details that are safe to show to shoppers. */
export async function getPublicSettings(env: Env) {
  const settings = must(await createServiceClient(env).from("store_settings").select(PUBLIC_COLUMNS).single());
  return { ...settings, social_links: (settings.social_links ?? {}) as Record<string, string> };
}

export type PublicSettings = Awaited<ReturnType<typeof getPublicSettings>>;
