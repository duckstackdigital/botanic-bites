import { data, Form, Link } from "react-router";
import { z } from "zod";
import { AuthPage } from "~/components/account/auth-page";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { parseForm } from "~/lib/forms.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import type { Route } from "./+types/forgot-password";

export const meta: Route.MetaFunction = () => [
  { title: "Reset your password | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

const schema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address, like name@example.com")),
});

type Result = { sentTo?: string; error?: string };

export async function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  if (await isRateLimited(request, env, "reset")) return data<Result>({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return data<Result>({ error: form.errors.email }, { status: 400 });
  await context
    .get(sessionContext)
    .db.auth.resetPasswordForEmail(form.data.email, { redirectTo: `${env.SITE_URL}/account/details` });
  return data<Result>({ sentTo: form.data.email });
}

export default function ForgotPassword({ actionData }: Route.ComponentProps) {
  if (actionData?.sentTo) {
    return (
      <AuthPage title="Check your email" intro={`If ${actionData.sentTo} has an account, a reset link is on its way.`}>
        <p className="text-muted-foreground text-sm">Nothing after a few minutes? Look in your spam folder.</p>
        <Button asChild variant="outline" size="lg">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Reset your password" intro="We'll email you a link to choose a new one.">
      <Form method="post" className="grid gap-5" noValidate>
        <FormField
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          error={actionData?.error}
        />
        <SubmitButton size="lg">Email me a link</SubmitButton>
      </Form>
    </AuthPage>
  );
}
