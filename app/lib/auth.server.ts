import type { User } from "@supabase/supabase-js";
import { type MiddlewareFunction, type RouterContextProvider, redirect } from "react-router";
import { cloudflareContext, sessionContext } from "./context.server";
import { createUserClient, type Db } from "./supabase.server";

export type Session = {
  /** Database client that acts as the visitor, with row level security. */
  db: Db;
  user: User | null;
  staffRole: "owner" | "staff" | null;
};

const hasAuthCookie = (request: Request) => /(^|;\s*)sb-[^=]+-auth-token/.test(request.headers.get("Cookie") ?? "");

/** Loads the visitor once per request and forwards refreshed auth cookies. */
export const sessionMiddleware: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  const { env } = context.get(cloudflareContext);
  const headers = new Headers();
  const db = createUserClient(request, env, headers);
  let user: User | null = null;
  let staffRole: Session["staffRole"] = null;
  if (hasAuthCookie(request)) {
    user = (await db.auth.getUser()).data.user;
    if (user) {
      const { data } = await db.from("staff").select("role").eq("user_id", user.id).maybeSingle();
      staffRole = (data?.role as Session["staffRole"]) ?? null;
    }
  }
  context.set(sessionContext, { db, user, staffRole });

  const response = await next();
  for (const cookie of headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  // Pages carry the visitor's cart and account state, so shared caches must not keep them.
  if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-cache");
  return response;
};

/**
 * Only allow same-site relative paths, so a crafted link cannot redirect elsewhere. The value is read the way a browser
 * reads it, which ignores tabs and line breaks and takes a backslash for a slash.
 */
export function safeRedirectPath(value: FormDataEntryValue | string | null, fallback: string): string {
  const site = "https://site.invalid";
  if (typeof value !== "string" || !value.startsWith("/") || !URL.canParse(value, site)) return fallback;
  const url = new URL(value, site);
  if (url.origin !== site || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}

export const requireUserMiddleware: MiddlewareFunction<Response> = ({ request, context }) => {
  if (!context.get(sessionContext).user) throw redirect(loginPath(request));
};

export const requireStaffMiddleware: MiddlewareFunction<Response> = ({ request, context }) => {
  const { user, staffRole } = context.get(sessionContext);
  if (!user) throw redirect(loginPath(request));
  // A plain 404 avoids confirming to customers that the admin lives here.
  if (!staffRole) throw new Response("Not found", { status: 404 });
};

function loginPath(request: Request): string {
  const url = new URL(request.url);
  const path = url.pathname.replace(/(\/_)?\.data$/, "") || "/";
  return `/login?next=${encodeURIComponent(path + url.search)}`;
}

/** The signed-in user, for loaders behind requireUserMiddleware. */
export function getUser(context: Readonly<RouterContextProvider>): User {
  const { user } = context.get(sessionContext);
  if (!user) throw redirect("/login");
  return user;
}

export function requireOwner(context: Readonly<RouterContextProvider>): void {
  if (context.get(sessionContext).staffRole !== "owner")
    throw new Response("Only the store owner can do this", { status: 403 });
}
