import { data, redirect } from "react-router";
import { z } from "zod";
import { TOO_MANY, withinFormLimit } from "~/components/store/form-guard.server";
import type { NewsletterResult } from "~/components/store/newsletter-form";
import { cloudflareContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { parseForm } from "~/lib/forms.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/newsletter";

const schema = z.object({
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")),
  company: z.string().optional(),
});

// The same words whether or not the address was already on the list, so the form reveals nothing.
const DONE: NewsletterResult = { ok: true, message: "Check your inbox to confirm your address." };

const fail = (message: string, status: number) => data<NewsletterResult>({ ok: false, message }, { status });

export function loader() {
  return redirect("/");
}

export async function action({ request, context }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return fail(form.errors.email ?? "Enter a valid email address.", 400);
  if (form.data.company) return data(DONE);
  if (!(await withinFormLimit(env, request))) return fail(TOO_MANY, 429);

  const { error } = await createServiceClient(env).rpc("subscribe", {
    p_email: form.data.email,
    p_source: "footer",
    p_confirmed: false,
  });
  if (error) {
    console.error("subscribe failed", error.message);
    return fail("We couldn't sign you up. Please try again.", 500);
  }
  ctx.waitUntil(flushOutbox(env));
  return data(DONE);
}
