import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type Db = SupabaseClient<Database>;

/**
 * Acts as the visitor: row level security applies. Refreshed session cookies
 * are appended to `headers`, which the root middleware adds to the response.
 */
export function createUserClient(request: Request, env: Env, headers: Headers): Db {
  return createServerClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { httpOnly: true, secure: env.SITE_URL.startsWith("https://"), sameSite: "lax", path: "/" },
    cookies: {
      getAll: () =>
        parseCookieHeader(request.headers.get("Cookie") ?? "").map(({ name, value }) => ({ name, value: value ?? "" })),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) {
          headers.append("Set-Cookie", serializeCookieHeader(name, value, options));
        }
      },
    },
  }) as unknown as Db;
}

/**
 * Bypasses row level security. Only for server jobs, webhooks, carts and
 * checkout, never for anything that echoes a visitor's own query.
 */
export function createServiceClient(env: Env): Db {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Unwraps a Supabase result, throwing so the error boundary and logs see it. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}
