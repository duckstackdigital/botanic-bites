import { data, redirect } from "react-router";
import { z } from "zod";
import { TOO_MANY, withinFormLimit } from "~/components/store/form-guard.server";
import { cloudflareContext } from "~/lib/context.server";
import { parseForm } from "~/lib/forms.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/stock-alert";

const schema = z.object({
  variantId: z.uuid("Choose an option first."),
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")),
  company: z.string().optional(),
});

export type StockAlertResult = { ok: boolean; message: string; variantId: string };

export function loader() {
  return redirect("/");
}

export async function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const formData = await request.formData();
  const variantId = String(formData.get("variantId"));
  const fail = (message: string, status: number) =>
    data<StockAlertResult>({ ok: false, message, variantId }, { status });
  const form = parseForm(schema, formData);
  if (!form.ok) return fail(Object.values(form.errors)[0] ?? "Check the form and try again.", 400);
  const done: StockAlertResult = { ok: true, message: `We'll email ${form.data.email} when it's back.`, variantId };
  if (form.data.company) return data(done);
  if (!(await withinFormLimit(env, request))) return fail(TOO_MANY, 429);

  const { error } = await createServiceClient(env)
    .from("stock_alerts")
    .insert({ variant_id: form.data.variantId, email: form.data.email });
  // 23505: this address is already waiting for this plant, which is what they asked for.
  if (error && error.code !== "23505") {
    console.error("stock alert failed", error.message);
    return fail("We couldn't save that. Please try again.", 500);
  }
  return data(done);
}
