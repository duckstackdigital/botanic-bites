import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "react-router";
import { safeRedirectPath } from "~/lib/auth.server";
import { sessionContext } from "~/lib/context.server";
import type { Route } from "./+types/confirm";

const TYPES: readonly string[] = ["signup", "email", "magiclink", "recovery", "email_change", "invite"];

/** Lands links from sign-up, reset and email-change messages. Templates are in supabase/templates. */
export async function loader({ url, context }: Route.LoaderArgs) {
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") ?? "";
  const next = safeRedirectPath(url.searchParams.get("next"), "/account");
  if (tokenHash && TYPES.includes(type)) {
    const { error } = await context
      .get(sessionContext)
      .db.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
    if (!error) return redirect(next);
  }
  return redirect("/login?expired=1");
}
