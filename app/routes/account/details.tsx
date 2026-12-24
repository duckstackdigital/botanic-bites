import { useEffect } from "react";
import { data, useFetcher } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { useFormErrors } from "~/hooks/use-form-errors";
import { getUser } from "~/lib/auth.server";
import { optionalPhone } from "~/lib/checkout";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { createServiceClient } from "~/lib/supabase.server";
import type { Route } from "./+types/details";

export async function loader({ context }: Route.LoaderArgs) {
  const user = getUser(context);
  const { env } = context.get(cloudflareContext);
  const [customer, subscriber] = await Promise.all([
    context
      .get(sessionContext)
      .db.from("customers")
      .select("first_name, last_name, phone")
      .eq("user_id", user.id)
      .maybeSingle(),
    // Subscribers are staff-only, so look up just this person's own confirmed address.
    createServiceClient(env)
      .from("subscribers")
      .select("status")
      .eq("email", user.email ?? "")
      .maybeSingle(),
  ]);
  return {
    email: user.email ?? "",
    profile: customer.data ?? { first_name: "", last_name: "", phone: "" },
    subscribed: subscriber.data?.status === "subscribed",
  };
}

const schema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("profile"),
    first_name: z.string().trim().min(1, "Enter your first name").max(100),
    last_name: z.string().trim().min(1, "Enter your surname").max(100),
    phone: optionalPhone,
  }),
  z.object({
    intent: z.literal("email"),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address, like name@example.com")),
  }),
  z.object({
    intent: z.literal("password"),
    password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
  }),
  z.object({
    intent: z.literal("marketing"),
    subscribed: z.enum(["true", "false"]).transform((value) => value === "true"),
  }),
]);

type Result = { ok: boolean; message?: string; errors?: FieldErrors };

export async function action({ request, context }: Route.ActionArgs) {
  const user = getUser(context);
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return data<Result>({ ok: false, errors: form.errors }, { status: 400 });
  const service = createServiceClient(env);

  switch (form.data.intent) {
    case "profile": {
      const { first_name, last_name, phone } = form.data;
      const { error } = await service.from("customers").update({ first_name, last_name, phone }).eq("user_id", user.id);
      if (error) throw new Error(error.message);
      return data<Result>({ ok: true, message: "Details saved" });
    }
    case "email": {
      const { error } = await db.auth.updateUser(
        { email: form.data.email },
        { emailRedirectTo: `${env.SITE_URL}/account/details` },
      );
      if (error)
        return data<Result>(
          { ok: false, errors: { email: "We couldn't change your email to that address." } },
          { status: 400 },
        );
      return data<Result>({ ok: true, message: "Confirm the change from both your old and new inbox" });
    }
    case "password": {
      const { error } = await db.auth.updateUser({ password: form.data.password });
      if (error) {
        const reason =
          error.code === "same_password" ? "That is already your password" : "Choose a less common password";
        return data<Result>({ ok: false, errors: { password: reason } }, { status: 400 });
      }
      return data<Result>({ ok: true, message: "Password saved" });
    }
    case "marketing": {
      const email = user.email ?? "";
      if (form.data.subscribed) {
        await service.rpc("subscribe", { p_email: email, p_source: "account", p_confirmed: true });
      } else {
        await service
          .from("subscribers")
          .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
          .eq("email", email);
      }
      return data<Result>({
        ok: true,
        message: form.data.subscribed ? "You're on the list" : "You won't get promotional emails",
      });
    }
  }
}

export default function AccountDetails({ loaderData }: Route.ComponentProps) {
  const { profile, email, subscribed } = loaderData;
  return (
    <div className="grid max-w-xl gap-12">
      <h1 className="sr-only">Your details</h1>
      <SettingsForm intent="profile" title="Name and phone" submitLabel="Save details">
        {(errors) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="First name"
                name="first_name"
                autoComplete="given-name"
                required
                defaultValue={profile.first_name}
                error={errors.first_name}
              />
              <FormField
                label="Surname"
                name="last_name"
                autoComplete="family-name"
                required
                defaultValue={profile.last_name}
                error={errors.last_name}
              />
            </div>
            <FormField
              label="Phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              defaultValue={profile.phone}
              error={errors.phone}
            />
          </>
        )}
      </SettingsForm>
      <MarketingSwitch subscribed={subscribed} />
      <SettingsForm intent="email" title="Email address" submitLabel="Change email">
        {(errors) => (
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={email}
            error={errors.email}
            hint="We'll ask you to confirm from both addresses"
          />
        )}
      </SettingsForm>
      <SettingsForm id="password" intent="password" title="Password" submitLabel="Save password">
        {(errors) => (
          <FormField
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            error={errors.password}
            hint="At least 8 characters. You can always sign in with an emailed code instead."
          />
        )}
      </SettingsForm>
    </div>
  );
}

function useResultToast(result: Result | undefined) {
  useEffect(() => {
    if (result?.ok && result.message) toast.success(result.message);
  }, [result]);
}

type SettingsFormProps = {
  id?: string;
  intent: string;
  title: string;
  submitLabel: string;
  children: (errors: FieldErrors) => React.ReactNode;
};

function SettingsForm({ id, intent, title, submitLabel, children }: SettingsFormProps) {
  const fetcher = useFetcher<Result>();
  const { errors, onChange } = useFormErrors(fetcher.data?.errors);
  useResultToast(fetcher.data);
  return (
    <fetcher.Form id={id} method="post" noValidate onChange={onChange} className="grid gap-4">
      <h2 className="text-xl font-medium">{title}</h2>
      <input type="hidden" name="intent" value={intent} />
      {children(errors)}
      <div>
        <SubmitButton fetcher={fetcher} variant="outline">
          {submitLabel}
        </SubmitButton>
      </div>
    </fetcher.Form>
  );
}

function MarketingSwitch({ subscribed }: { subscribed: boolean }) {
  const fetcher = useFetcher<Result>();
  useResultToast(fetcher.data);
  const pending = fetcher.formData?.get("subscribed");
  const checked = pending == null ? subscribed : pending === "true";
  return (
    <Label
      htmlFor="marketing"
      className="flex min-h-11 cursor-pointer items-start justify-between gap-6 border-y py-5 font-normal"
    >
      <span>
        <span className="block text-base font-bold">New plants, restocks and offers</span>
        <span className="text-muted-foreground mt-1 block leading-normal">
          Order updates are always sent, whatever you choose here.
        </span>
      </span>
      <Switch
        id="marketing"
        checked={checked}
        onCheckedChange={(value) =>
          fetcher.submit({ intent: "marketing", subscribed: String(value) }, { method: "post" })
        }
      />
    </Label>
  );
}
