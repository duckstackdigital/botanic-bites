import { useEffect, useRef } from "react";
import { data, Form, useRouteLoaderData } from "react-router";
import { z } from "zod";
import { FormField } from "~/components/form-field";
import { TOO_MANY, withinFormLimit } from "~/components/store/form-guard.server";
import { SubmitButton } from "~/components/submit-button";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { useFormErrors } from "~/hooks/use-form-errors";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { seo } from "~/lib/seo";
import { createServiceClient } from "~/lib/supabase.server";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/contact";

export async function loader({ context }: Route.LoaderArgs) {
  const { db, user } = context.get(sessionContext);
  if (!user) return { name: "", email: "" };
  const { data: customer } = await db
    .from("customers")
    .select("first_name, last_name")
    .eq("user_id", user.id)
    .maybeSingle();
  return { name: customer ? `${customer.first_name} ${customer.last_name}`.trim() : "", email: user.email ?? "" };
}

const schema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(100, "Keep your name under 100 characters."),
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")),
  phone: z.string().trim().max(30, "That phone number is too long.").default(""),
  message: z.string().trim().min(5, "Write your message.").max(4000, "Keep it under 4000 characters."),
  company: z.string().optional(),
});

type Result = { sentFor?: string; errors?: FieldErrors };

export async function action({ request, context }: Route.ActionArgs) {
  const { env, ctx } = context.get(cloudflareContext);
  const form = parseForm(schema, await request.formData());
  if (!form.ok) return data<Result>({ errors: form.errors }, { status: 400 });
  const { company, ...message } = form.data;
  if (company) return data<Result>({ sentFor: message.email });
  if (!(await withinFormLimit(env, request))) {
    return data<Result>({ errors: { form: TOO_MANY } }, { status: 429 });
  }
  const { error } = await createServiceClient(env).from("contact_messages").insert(message);
  if (error) {
    console.error("contact message failed", error.message);
    return data<Result>(
      { errors: { form: "Your message didn't send. Please try again or email us." } },
      { status: 500 },
    );
  }
  ctx.waitUntil(flushOutbox(env));
  return data<Result>({ sentFor: message.email });
}

export function meta({ matches }: Route.MetaArgs) {
  return seo({
    title: "Contact",
    description: "Ask about plants, orders or collection.",
    path: "/pages/contact",
    siteUrl: matches[0].loaderData.siteUrl,
  });
}

export default function Contact({ loaderData, actionData }: Route.ComponentProps) {
  const settings = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.settings;
  const formRef = useRef<HTMLFormElement>(null);
  const { errors, onChange } = useFormErrors(actionData?.errors);

  useEffect(() => {
    if (actionData?.errors) formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [actionData]);

  return (
    <div className="container-page py-8 lg:py-12">
      <h1 className="text-3xl font-medium lg:text-4xl">Contact us</h1>
      <p className="text-muted-foreground mt-2 max-w-prose">
        Questions about a plant or an order? Send us a message.
        {settings?.support_email && (
          <> For a damaged plant, email your photos to {settings.support_email} within 12 hours of delivery.</>
        )}
      </p>
      <div className="mt-8 grid gap-10 lg:grid-cols-[3fr_2fr] lg:gap-16">
        {actionData?.sentFor ? (
          <Alert role="status" className="self-start">
            <AlertTitle>Message sent</AlertTitle>
            <AlertDescription>Thanks. We'll reply to {actionData.sentFor}.</AlertDescription>
          </Alert>
        ) : (
          <Form
            ref={formRef}
            method="post"
            preventScrollReset
            noValidate
            onChange={onChange}
            className="grid gap-4 sm:grid-cols-2"
          >
            {errors.form && (
              <Alert variant="destructive" className="sm:col-span-2">
                <AlertDescription>{errors.form}</AlertDescription>
              </Alert>
            )}
            <FormField
              label="Name"
              name="name"
              required
              autoComplete="name"
              defaultValue={loaderData.name}
              error={errors.name}
            />
            <FormField
              label="Email"
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={loaderData.email}
              error={errors.email}
            />
            <FormField
              label="Phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              error={errors.phone}
              className="sm:col-span-2"
            />
            <FormField
              label="Message"
              name="message"
              multiline
              required
              rows={6}
              error={errors.message}
              className="sm:col-span-2"
            />
            {/* Hidden from people; bots fill it in. */}
            <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
            <SubmitButton size="lg" className="sm:justify-self-start">
              Send message
            </SubmitButton>
          </Form>
        )}
        {settings && (
          <dl className="grid content-start gap-5">
            {settings.support_email && (
              <Detail term="Email">
                <a href={`mailto:${settings.support_email}`} className="text-brand underline underline-offset-4">
                  {settings.support_email}
                </a>
              </Detail>
            )}
            {settings.phone && (
              <Detail term="Phone">
                <a
                  href={`tel:${settings.phone.replace(/\s/g, "")}`}
                  className="text-brand underline underline-offset-4"
                >
                  {settings.phone}
                </a>
              </Detail>
            )}
            {settings.pickup_address && (
              <Detail term="Collection address">
                {settings.pickup_name}
                <br />
                {settings.pickup_address}
              </Detail>
            )}
            {settings.pickup_hours && <Detail term="Collection hours">{settings.pickup_hours}</Detail>}
          </dl>
        )}
      </div>
    </div>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="border-t pt-3">
      <dt className="font-bold">{term}</dt>
      <dd className="text-muted-foreground mt-1">{children}</dd>
    </div>
  );
}
