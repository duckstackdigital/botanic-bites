import { data, Form, Link, redirect } from "react-router";
import { z } from "zod";
import { AuthPage } from "~/components/account/auth-page";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { useFormErrors } from "~/hooks/use-form-errors";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { findAccount, openInvite } from "~/lib/invites.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/admin-invite";

export const meta: Route.MetaFunction = () => [
  { title: "Join the team | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

const readInvite = (env: Env, url: URL) =>
  openInvite(env, url.searchParams.get("id") ?? "", url.searchParams.get("key") ?? "");

export async function loader({ url, context }: Route.LoaderArgs) {
  const invite = await readInvite(context.get(cloudflareContext).env, url);
  return { email: invite?.email ?? null };
}

const schema = z.object({
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
});

type Result = { errors?: FieldErrors };

export async function action({ request, url, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const fail = (errors: FieldErrors, status = 400) => data<Result>({ errors }, { status });
  if (await isRateLimited(request, env, "invite")) return fail({ form: RATE_LIMIT_MESSAGE }, 429);
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return fail(form.errors);
  const invite = await readInvite(env, url);
  if (!invite) return fail({ form: "This invite can no longer be used." });

  const service = createServiceClient(env);
  // Claimed before anything else, so that two submissions of one link cannot both use it.
  const claim = await service
    .from("staff_invites")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id)
    .is("accepted_at", null)
    .select("id");
  if (!claim.data?.length) return fail({ form: "This invite can no longer be used." });
  const release = () => service.from("staff_invites").update({ accepted_at: null }).eq("id", invite.id);

  const { password } = form.data;
  const existing = await findAccount(env, invite.email);
  // A confirmed account keeps its password: its owner signs in as usual. An unconfirmed one could have been
  // registered by anyone, so the password chosen from this email replaces whatever it had.
  const keepPassword = Boolean(existing?.email_confirmed_at);
  let userId = existing?.id;
  if (!keepPassword) {
    const account = { password, email_confirm: true };
    const saved = existing
      ? await service.auth.admin.updateUserById(existing.id, account)
      : await service.auth.admin.createUser({ ...account, email: invite.email });
    if (saved.error) {
      await release();
      return saved.error.code === "weak_password"
        ? fail({ password: "Choose a less common password" })
        : fail({ form: "We couldn't create your sign-in just now. Try again in a minute." });
    }
    userId = saved.data.user.id;
  }

  const added = await service
    .from("staff")
    .upsert({ user_id: userId as string, role: "staff" }, { onConflict: "user_id", ignoreDuplicates: true });
  if (added.error) {
    await release();
    return fail({ form: "We couldn't add you to the team just now. Try again in a minute." });
  }
  if (keepPassword) throw redirect("/login?next=/admin");

  const { error } = await context.get(sessionContext).db.auth.signInWithPassword({ email: invite.email, password });
  throw redirect(error ? "/login?next=/admin&with=password" : "/admin");
}

export default function AdminInvite({ loaderData, actionData }: Route.ComponentProps) {
  const { errors, onChange } = useFormErrors(actionData?.errors);

  if (!loaderData.email) {
    return (
      <AuthPage title="This invite can't be used" intro="It has expired, was cancelled or was already used.">
        <p className="text-muted-foreground">
          Ask the store owner to send a new one. If you already chose a password,{" "}
          <Link to="/login?next=/admin&with=password" className="text-brand underline underline-offset-4">
            sign in
          </Link>
          .
        </p>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Join the team" intro={`Choose a password for ${loaderData.email}.`}>
      <Form method="post" className="grid gap-5" noValidate onChange={onChange}>
        {errors.form && (
          <p role="alert" className="text-destructive">
            {errors.form}
          </p>
        )}
        {/* Lets password managers save the password against the right address. */}
        <input type="email" name="email" value={loaderData.email} autoComplete="username" readOnly hidden />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.password}
          hint="At least 8 characters"
        />
        <SubmitButton size="lg">Create password</SubmitButton>
      </Form>
    </AuthPage>
  );
}
