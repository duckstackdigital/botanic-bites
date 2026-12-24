import type { Db } from "~/lib/supabase.server";

export async function getOrderPrefix(db: Db): Promise<string> {
  const { data } = await db.from("store_settings").select("order_prefix").single();
  return data?.order_prefix ?? "#";
}

export const customerName = (person: { first_name: string; last_name: string; email: string }) =>
  `${person.first_name} ${person.last_name}`.trim() || person.email;

/** Search words with the characters that would break a PostgREST filter removed. */
export const searchWords = (query: string) =>
  query
    .split(/\s+/)
    .map((word) => word.replace(/[,()"\\%*:]/g, ""))
    .filter(Boolean)
    .slice(0, 5);

export const personFilter = (word: string) =>
  `email.ilike.%${word}%,first_name.ilike.%${word}%,last_name.ilike.%${word}%`;
