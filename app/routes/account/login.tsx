import { data, Form, Link, redirect, useSearchParams } from "react-router";
import { z } from "zod";
import { AuthPage } from "~/components/account/auth-page";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useFormErrors } from "~/hooks/use-form-errors";
import { safeRedirectPath } from "~/lib/auth.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "~/lib/rate-limit.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [
  { title: "Sign in | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export function loader({ url, context }: Route.LoaderArgs) {
  if (context.get(sessionContext).user) throw redirect(safeRedirectPath(url.searchParams.get("next"), "/account"));
  return null;
}

const email = z.string().trim().toLowerCase().pipe(z.email("Enter an email address, like name@example.com"));
const schema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("send-code"), email }),
  z.object({
    intent: z.literal("verify-code"),
    email,
    code: z
      .string()
      .transform((value) => value.replace(/\s/g, ""))
      .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code from the email")),
  }),
  z.object({ intent: z.literal("password"), email, password: z.string().min(1, "Enter your password") }),
]);

type Result = { step: "email" | "code"; email?: string; resent?: boolean; errors?: FieldErrors; message?: string };

export async function action({ request, url, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const formData = await request.formData();
  const typedEmail = String(formData.get("email") ?? "");
  // Both buttons on the code screen come back to the code screen.
  const step = formData.has("code") ? "code" : "email";
  if (await isRateLimited(request, env, "login"))
    return data<Result>({ step, email: typedEmail, message: RATE_LIMIT_MESSAGE }, { status: 429 });
  const form = parseForm(schema, formData);
  if (!form.ok) return data<Result>({ step, email: typedEmail, errors: form.errors }, { status: 400 });
  const next = safeRedirectPath(url.searchParams.get("next"), "/account");

  switch (form.data.intent) {
    case "send-code": {
      const { error } = await db.auth.signInWithOtp({
        email: form.data.email,
        options: { shouldCreateUser: true, emailRedirectTo: `${env.SITE_URL}${next}` },
      });
      if (error)
        return data<Result>(
          {
            step,
            email: form.data.email,
            message: "We couldn't send a code just now. Wait a minute, then try again.",
          },
          { status: 400 },
        );
      return data<Result>({ step: "code", email: form.data.email, resent: step === "code" });
    }
    case "verify-code": {
      const { error } = await db.auth.verifyOtp({ email: form.data.email, token: form.data.code, type: "email" });
      if (error)
        return data<Result>(
          {
            step: "code",
            email: form.data.email,
            errors: { code: "That code is wrong or has expired. Check the latest email, or send a new code." },
          },
          { status: 400 },
        );
      throw redirect(next);
    }
    case "password": {
      const { error } = await db.auth.signInWithPassword({ email: form.data.email, password: form.data.password });
      if (error)
        return data<Result>(
          {
            step: "email",
            email: form.data.email,
            errors: { password: "That email and password don't match. Try again, or use an emailed code instead." },
          },
          { status: 400 },
        );
      throw redirect(next);
    }
  }
}

export default function Login({ actionData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const usePassword = params.get("with") === "password";
  const { errors, onChange } = useFormErrors(actionData?.errors);
  const next = params.get("next");
  const register = next ? `/register?next=${encodeURIComponent(next)}` : "/register";
  const withParam = (value: string | null) => {
    const search = new URLSearchParams(params);
    if (value) search.set("with", value);
    else search.delete("with");
    return `?${search}`;
  };

  if (actionData?.step === "code") {
    return (
      <AuthPage
        title="Check your email"
        intro={<>We sent a 6-digit code to {actionData.email}. It works for one hour.</>}
      >
        {/* The keys stop React from reusing the email box, and what is in it, as the code box. */}
        <Form key="code" method="post" className="grid gap-5" noValidate onChange={onChange}>
          <input type="hidden" name="email" value={actionData.email} />
          {actionData.message && <Problem message={actionData.message} />}
          {actionData.resent && (
            <Alert role="status">
              <AlertDescription>We sent a new code to {actionData.email}. Use the newest one.</AlertDescription>
            </Alert>
          )}
          <FormField
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            autoFocus
            error={errors.code}
            className="[&_input]:h-14 [&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.4em]"
          />
          <SubmitButton size="lg" name="intent" value="verify-code">
            Sign in
          </SubmitButton>
          <SubmitButton variant="link" name="intent" value="send-code">
            Send a new code
          </SubmitButton>
        </Form>
        <Button asChild variant="link">
          <Link to={withParam(null)} reloadDocument>
            Use a different email
          </Link>
        </Button>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Sign in"
      intro={
        usePassword
          ? undefined
          : next?.startsWith("/account")
            ? "Enter the email you ordered with and we'll send you a code. Guest orders show up too."
            : "Enter your email and we'll send you a code. New here? This creates your account too."
      }
    >
      <Form key="email" method="post" className="grid gap-5" noValidate onChange={onChange}>
        {usePassword && (
          <p className="text-muted-foreground">
            Had an account on our old shop? That password won't work here.{" "}
            <Link to={withParam(null)} replace className="text-brand underline underline-offset-4">
              Sign in with a code
            </Link>{" "}
            instead.
          </p>
        )}
        {actionData?.message && <Problem message={actionData.message} />}
        {!actionData && params.has("expired") && (
          <Problem message="That link has expired or was already used. Sign in with an emailed code instead." />
        )}
        <FormField
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={actionData?.email}
          error={errors.email}
        />
        {usePassword ? (
          <>
            <FormField
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              error={errors.password}
            />
            <SubmitButton size="lg" name="intent" value="password">
              Sign in
            </SubmitButton>
            <Link to="/forgot-password" className="text-brand justify-self-center underline underline-offset-4">
              Forgot your password?
            </Link>
          </>
        ) : (
          <SubmitButton size="lg" name="intent" value="send-code">
            Email me a code
          </SubmitButton>
        )}
      </Form>
      <div className="grid gap-1">
        <Button asChild variant="link" size="lg">
          <Link to={withParam(usePassword ? null : "password")} replace>
            {usePassword ? "Sign in with a code instead" : "Use a password instead"}
          </Link>
        </Button>
        {!usePassword && (
          <p className="text-muted-foreground mt-2 text-center text-sm">
            Rather choose a password?{" "}
            <Link to={register} className="text-brand underline underline-offset-4">
              Create an account
            </Link>
          </p>
        )}
      </div>
    </AuthPage>
  );
}

function Problem({ message }: { message: string }) {
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
