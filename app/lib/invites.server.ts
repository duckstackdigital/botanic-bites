import { createServiceClient } from "./supabase.server";

const encoder = new TextEncoder();

/** An invite link's key is derived from a server secret, so reading the database or the email queue reveals none. */
export async function inviteKey(env: Env, id: string): Promise<string> {
  const secret = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SUPABASE_SECRET_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", secret, encoder.encode(`staff-invite:${id}`));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const inviteUrl = async (env: Env, id: string) =>
  `${env.SITE_URL}/admin-invite?id=${id}&key=${await inviteKey(env, id)}`;

/** The invite behind a link, if the link is genuine and can still be used. */
export async function openInvite(env: Env, id: string, key: string) {
  if (!id || key !== (await inviteKey(env, id))) return null;
  const { data } = await createServiceClient(env)
    .from("staff_invites")
    .select("id, email")
    .eq("id", id)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data ? { id: data.id, email: String(data.email) } : null;
}

/** Supabase has no lookup by email, so this reads through the accounts. */
export async function findAccount(env: Env, email: string) {
  const admin = createServiceClient(env).auth.admin;
  const wanted = email.toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const found = data.users.find((account) => account.email?.toLowerCase() === wanted);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
}
