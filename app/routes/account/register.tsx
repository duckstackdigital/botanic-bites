import { data, Form, Link, redirect, useSearchParams } from "react-router";
import { z } from "zod";
import { AuthPage } from "~/components/account/auth-page";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { useFormErrors } from "~/hooks/use-form-errors";
import { safeRedirectPath } from "~/lib/auth.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/register";

export const meta: Route.MetaFunction = () => [
  { title: "Create an account | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export function loader({ context }: Route.LoaderArgs) {
  if (context.get(sessionContext).user) throw redirect("/account");
  return null;
}

const schema = z.object({
  first_name: z.string().trim().min(1, "Enter your first name").max(100),
  last_name: z.string().trim().min(1, "Enter your surname").max(100),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address, like name@example.com")),
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
  accepts_marketing: z.literal("on").optional().transform(Boolean),
});

type Result = { sentTo?: string; errors?: FieldErrors };

export async function action({ request, url, context }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  if (await isRateLimited(request, env, "register"))
    return data<Result>({ errors: { form: RATE_LIMIT_MESSAGE } }, { status: 429 });
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return data<Result>({ errors: form.errors }, { status: 400 });
  const { email, password, first_name, last_name, accepts_marketing } = form.data;
  const { error } = await context.get(sessionContext).db.auth.signUp({
    email,
    password,
    options: {
      data: { first_name, last_name },
      emailRedirectTo: `${env.SITE_URL}${safeRedirectPath(url.searchParams.get("next"), "/account")}`,
    },
  });
  // An address that already has an account gets the same answer as a new one, so nobody can look up who shops here.
  if (error && error.code !== "user_already_exists") {
    const weak = error.code === "weak_password";
    return data<Result>(
      {
        errors: weak
          ? { password: "Choose a less common password" }
          : { form: "We couldn't create your account just now. Try again in a minute." },
      },
      { status: 400 },
    );
  }
  if (accepts_marketing) {
    await createServiceClient(env).rpc("subscribe", { p_email: email, p_first_name: first_name, p_source: "account" });
    ctx.waitUntil(flushOutbox(env));
  }
  return data<Result>({ sentTo: email });
}

export default function Register({ actionData }: Route.ComponentProps) {
  const { errors, onChange } = useFormErrors(actionData?.errors);
  const next = useSearchParams()[0].get("next");
  const login = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  if (actionData?.sentTo) {
    return (
      <AuthPage
        title="Check your email"
        intro={`We sent a link to ${actionData.sentTo}. Open it to finish setting up your account.`}
      >
        <p className="text-muted-foreground text-sm">
          Nothing after a few minutes? Look in your spam folder. If you already have an account,{" "}
          <Link to={login} className="text-brand underline underline-offset-4">
            sign in instead
          </Link>
          .
        </p>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Create an account" intro="Track orders and check out faster next time.">
      <Form method="post" className="grid gap-5" noValidate onChange={onChange}>
        {errors.form && (
          <p role="alert" className="text-destructive">
            {errors.form}
          </p>
        )}
        <div className="grid grid-cols-2 gap-4">
          <FormField
            label="First name"
            name="first_name"
            autoComplete="given-name"
            required
            error={errors.first_name}
          />
          <FormField label="Surname" name="last_name" autoComplete="family-name" required error={errors.last_name} />
        </div>
        <FormField
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          error={errors.email}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.password}
          hint="At least 8 characters"
        />
        <div className="flex min-h-11 items-center gap-3">
          <Checkbox id="accepts_marketing" name="accepts_marketing" />
          <Label htmlFor="accepts_marketing" className="py-3 leading-snug font-normal">
            Email me about new plants, restocks and offers
          </Label>
        </div>
        <SubmitButton size="lg">Create account</SubmitButton>
      </Form>
      <p className="text-muted-foreground text-center text-sm">
        Already have one?{" "}
        <Link to={login} className="text-brand underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
