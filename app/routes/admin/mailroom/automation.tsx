import { useEffect, useRef, useState } from "react";
import { data, type ShouldRevalidateFunctionArgs, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { Section, SelectField } from "~/components/admin/editor-fields";
import { useUnsavedGuard } from "~/components/admin/editor-state";
import { EmailPreview } from "~/components/admin/mailroom-preview";
import { PageHeader } from "~/components/admin/page-header";
import { SaveBar } from "~/components/admin/save-bar";
import { Dropdown, DropdownOption } from "~/components/dropdown";
import { FormField } from "~/components/form-field";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { MAX_SHORT, MAX_TEXT } from "~/lib/email/blocks";
import { loadStore } from "~/lib/email/data.server";
import { renderEmail } from "~/lib/email/render";
import { sendEmail } from "~/lib/email/resend.server";
import { sampleData } from "~/lib/email/sample";
import {
  type AutomationCopy,
  type AutomationKey,
  buildAutomationEmail,
  DELAYED_KEYS,
  DISCOUNT_KEYS,
  isAutomationKey,
  variablesFor,
} from "~/lib/email/templates";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/automation";

const UNITS = { minutes: 1, hours: 60, days: 1440 };
type Unit = keyof typeof UNITS;

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.name ?? "Automation"} | Admin` }];
}

async function findAutomation(db: Db, key: string) {
  const row = isAutomationKey(key)
    ? must(await db.from("email_automations").select("*").eq("key", key).limit(1))[0]
    : undefined;
  if (!row) throw new Response("Not found", { status: 404 });
  return { ...row, key: row.key as AutomationKey };
}

async function preview(env: Env, db: Db, key: AutomationKey, marketing: boolean, copy: AutomationCopy) {
  const store = await loadStore(db);
  const { subject, model } = buildAutomationEmail({
    key,
    copy,
    data: sampleData(key, env.SITE_URL),
    store,
    siteUrl: env.SITE_URL,
  });
  const unsubscribeUrl = marketing ? `${env.SITE_URL}/unsubscribe` : undefined;
  return {
    subject,
    replyTo: store.supportEmail,
    ...renderEmail(model, { siteUrl: env.SITE_URL, store, unsubscribeUrl }),
  };
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const row = await findAutomation(db, params.key);
  const discounts = DISCOUNT_KEYS.includes(row.key)
    ? must(await db.from("discounts").select("code").eq("is_active", true).not("code", "is", null))
    : [];
  const copy: AutomationCopy = {
    subject: row.subject,
    heading: row.heading,
    body: row.body,
    discountCode: row.discount_code ? String(row.discount_code) : null,
  };
  const { subject, html } = await preview(env, db, row.key, row.category === "marketing", copy);
  const unit: Unit = row.delay_minutes % 1440 === 0 ? "days" : row.delay_minutes % 60 === 0 ? "hours" : "minutes";
  return {
    automationKey: row.key,
    name: row.name,
    description: row.description,
    form: {
      subject: copy.subject,
      heading: copy.heading,
      body: copy.body,
      discountCode: copy.discountCode ?? "",
      delay: String(row.delay_minutes / UNITS[unit]),
      unit: unit as string,
    },
    preview: { subject, html },
    variables: variablesFor(row.key),
    delayed: DELAYED_KEYS.includes(row.key),
    hasDiscount: DISCOUNT_KEYS.includes(row.key),
    codes: discounts.flatMap((d) => (d.code ? [String(d.code)] : [])),
  };
}

const formSchema = z.object({
  intent: z.enum(["preview", "test", "save"]),
  subject: z.string().trim().min(1, "Add a subject line").max(MAX_SHORT),
  heading: z.string().trim().min(1, "Add a heading").max(MAX_SHORT),
  body: z.string().max(MAX_TEXT).default(""),
  discountCode: z.string().max(40).default(""),
  delay: z.coerce.number().int("Use a whole number").min(0, "Use zero or more").max(10_000),
  unit: z.enum(["minutes", "hours", "days"]),
});

type Result = {
  message?: string;
  error?: string;
  errors?: FieldErrors;
  subject?: string;
  html?: string;
  saved?: boolean;
};

export async function action({ request, params, context }: Route.ActionArgs) {
  const { db, user } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const row = await findAutomation(db, params.key);
  const parsed = parseForm(formSchema, await request.formData());
  if (!parsed.ok) return data({ errors: parsed.errors } satisfies Result, { status: 400 });
  const { intent, subject, heading, body, discountCode, delay, unit } = parsed.data;
  const code = DISCOUNT_KEYS.includes(row.key) ? discountCode || null : null;

  if (intent === "save") {
    const values = {
      subject,
      heading,
      body,
      discount_code: code,
      ...(DELAYED_KEYS.includes(row.key) ? { delay_minutes: delay * UNITS[unit] } : {}),
    };
    must(await db.from("email_automations").update(values).eq("key", row.key).select("key"));
    return { message: "Email saved", saved: true } satisfies Result;
  }

  const copy = { subject, heading, body, discountCode: code };
  const email = await preview(env, db, row.key, row.category === "marketing", copy);
  if (intent === "preview") return { subject: email.subject, html: email.html } satisfies Result;
  if (!user?.email) return data({ error: "Your login has no email address to send to." }, { status: 400 });
  try {
    await sendEmail(
      env,
      { ...email, to: user.email, subject: `[Test] ${email.subject}` },
      `test:${crypto.randomUUID()}`,
    );
  } catch (error) {
    console.error(error);
    return data({ error: "The test didn't send. Try again in a minute." }, { status: 502 });
  }
  return { message: `Test sent to ${user.email}` } satisfies Result;
}

export function shouldRevalidate({ formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const intent = formData?.get("intent");
  return intent === "preview" || intent === "test" ? false : defaultShouldRevalidate;
}

export default function AutomationPage({ loaderData }: Route.ComponentProps) {
  return <Editor key={loaderData.automationKey} {...loaderData} />;
}

function Editor(props: Route.ComponentProps["loaderData"]) {
  const action = useFetcher<Result>();
  const previewer = useFetcher<Result>();
  const [form, setForm] = useState(props.form);
  const [saved, setSaved] = useState(() => JSON.stringify(props.form));
  const current = JSON.stringify(form);
  const dirty = current !== saved;
  const submitted = useRef(saved);
  const requested = useRef(saved);
  const errors = action.data?.errors;
  const html = previewer.data?.html ?? props.preview.html;
  const subject = previewer.data?.subject ?? props.preview.subject;

  const requestPreview = previewer.submit;
  useEffect(() => {
    if (current === requested.current) return;
    const timer = setTimeout(() => {
      requested.current = current;
      requestPreview({ intent: "preview", ...(JSON.parse(current) as typeof props.form) }, { method: "post" });
    }, 700);
    return () => clearTimeout(timer);
  }, [current, requestPreview]);

  useEffect(() => {
    if (action.data?.saved) setSaved(submitted.current);
  }, [action.data]);
  useActionToast(action.data);

  const blocker = useUnsavedGuard(dirty, action.state !== "idle");

  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((previous) => ({ ...previous, [name]: event.target.value })),
  });
  const submit = (intent: string) => {
    submitted.current = current;
    action.submit({ intent, ...form }, { method: "post" });
  };

  return (
    <>
      <PageHeader
        title={props.name}
        description={props.description}
        back={{ to: "/admin/mailroom/automations", label: "Automations" }}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="grid min-w-0 grid-cols-1 content-start gap-4">
          <Section title="Wording">
            <FormField
              label="Subject line"
              name="subject"
              required
              maxLength={MAX_SHORT}
              error={errors?.subject}
              {...field("subject")}
            />
            <FormField
              label="Heading"
              name="heading"
              required
              maxLength={MAX_SHORT}
              error={errors?.heading}
              {...field("heading")}
            />
            <FormField
              multiline
              label="Message"
              name="body"
              rows={6}
              maxLength={MAX_TEXT}
              error={errors?.body}
              hint={`You can use ${props.variables.map((v) => `{{${v}}}, `).join("")}**bold** and [links](https://…). Order details and buttons are added for you.`}
              {...field("body")}
            />
          </Section>
          {(props.delayed || props.hasDiscount) && (
            <Section title="Timing and discount">
              {props.delayed && (
                <div className="grid gap-1.5">
                  <Label htmlFor="delay">Wait before sending</Label>
                  <div className="flex gap-2">
                    <Input
                      id="delay"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      className="w-28"
                      aria-invalid={Boolean(errors?.delay)}
                      {...field("delay")}
                    />
                    <Dropdown
                      aria-label="Unit of time"
                      value={form.unit}
                      onValueChange={(unit) => setForm((previous) => ({ ...previous, unit }))}
                    >
                      <DropdownOption value="minutes">minutes</DropdownOption>
                      <DropdownOption value="hours">hours</DropdownOption>
                      <DropdownOption value="days">days</DropdownOption>
                    </Dropdown>
                  </div>
                  {errors?.delay && (
                    <p role="alert" className="text-destructive text-sm">
                      {errors.delay}
                    </p>
                  )}
                </div>
              )}
              {props.hasDiscount && (
                <SelectField
                  label="Discount code to include"
                  value={form.discountCode}
                  onChange={(discountCode) => setForm((previous) => ({ ...previous, discountCode }))}
                >
                  <DropdownOption value="">No code</DropdownOption>
                  {[...new Set([...props.codes, ...(form.discountCode ? [form.discountCode] : [])])].map((code) => (
                    <DropdownOption key={code} value={code}>
                      {code}
                    </DropdownOption>
                  ))}
                </SelectField>
              )}
            </Section>
          )}
        </div>
        <div className="grid min-w-0 grid-cols-1 content-start gap-2">
          <EmailPreview subject={subject} html={html} busy={previewer.state !== "idle"} />
          <p className="text-muted-foreground text-sm">The names, order and plants shown here are examples.</p>
        </div>
      </div>
      <SaveBar
        dirty={dirty}
        busy={action.state !== "idle" && action.formData?.get("intent") === "save"}
        saved={action.data?.saved}
        savedText="Email saved"
        problems={Object.keys(errors ?? {}).length}
        blocker={blocker}
      >
        <Button variant="outline" disabled={action.state !== "idle"} onClick={() => submit("test")}>
          Send test to me
        </Button>
        <Button disabled={action.state !== "idle" || !dirty} onClick={() => submit("save")}>
          Save email
        </Button>
      </SaveBar>
    </>
  );
}
