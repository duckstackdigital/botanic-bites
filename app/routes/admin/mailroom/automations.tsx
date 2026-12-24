import { useId } from "react";
import { Link, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/mailroom-parts";
import { PageHeader } from "~/components/admin/page-header";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/automations";

const GROUPS = [
  { category: "transactional", title: "Customer emails", note: "Order updates and replies to something a person did." },
  { category: "marketing", title: "Marketing", note: "Include an unsubscribe link and skip anyone who has left." },
  { category: "staff", title: "Staff alerts", note: "Sent to you." },
];

export function meta() {
  return [{ title: "Automations | Admin" }];
}

const delayLabel = (minutes: number) => {
  if (minutes === 0) return "Sends straight away";
  if (minutes % 1440 === 0) return `Sends after ${pluralise(minutes / 1440, "day")}`;
  if (minutes % 60 === 0) return `Sends after ${pluralise(minutes / 60, "hour")}`;
  return `Sends after ${pluralise(minutes, "minute")}`;
};

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const automations = must(await db.from("email_automations").select("*").order("position"));
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const counts = await Promise.all(
    automations.map((a) =>
      db
        .from("email_outbox")
        .select("id", { count: "exact", head: true })
        .eq("automation_key", a.key)
        .gte("sent_at", since),
    ),
  );
  return {
    automations: automations.map((a, index) => ({
      key: a.key,
      name: a.name,
      description: a.description,
      category: a.category,
      enabled: a.is_enabled,
      delay: delayLabel(a.delay_minutes),
      sent: counts[index].count ?? 0,
    })),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const parsed = parseForm(
    z.object({ key: z.string().min(1), enabled: z.enum(["true", "false"]) }),
    await request.formData(),
  );
  if (!parsed.ok) return { error: "That change didn't save." };
  const enabled = parsed.data.enabled === "true";
  must(await db.from("email_automations").update({ is_enabled: enabled }).eq("key", parsed.data.key).select("key"));
  return { message: enabled ? "Automation switched on" : "Automation switched off" };
}

type Automation = Route.ComponentProps["loaderData"]["automations"][number];

export default function Automations({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <PageHeader title="Automations" description="Emails the shop sends on its own." />
      <div className="grid gap-8">
        {GROUPS.map((group) => (
          <section key={group.category} aria-labelledby={group.category}>
            <h2 id={group.category} className="text-lg font-medium">
              {group.title}
            </h2>
            <p className="text-muted-foreground mb-3 text-sm">{group.note}</p>
            <ul className="bg-card divide-y rounded-lg border">
              {loaderData.automations
                .filter((a) => a.category === group.category)
                .map((automation) => (
                  <AutomationRow key={automation.key} automation={automation} />
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function AutomationRow({ automation }: { automation: Automation }) {
  const fetcher = useFetcher<typeof action>();
  const id = useId();
  useActionToast(fetcher.data);
  const pending = fetcher.formData?.get("enabled");
  const enabled = pending ? pending === "true" : automation.enabled;
  return (
    <li className="flex items-start gap-3 p-4">
      <div className="min-w-0 flex-1">
        <h3 id={id} className="font-medium">
          {automation.name}
        </h3>
        <p className="text-muted-foreground text-sm">{automation.description}</p>
        <p className="text-muted-foreground mt-1 text-sm">
          {automation.delay}. {automation.sent} sent in the last 7 days.
        </p>
        <Button asChild variant="link" className="h-11 px-0">
          <Link to={`/admin/mailroom/automations/${automation.key}`} aria-describedby={id}>
            Edit email
          </Link>
        </Button>
      </div>
      {/* The padding around the switch makes a comfortable touch target. */}
      <label htmlFor={`${id}-switch`} className="flex min-h-11 items-center gap-2 pl-2 text-sm">
        <span className="text-muted-foreground w-6">{enabled ? "On" : "Off"}</span>
        <Switch
          id={`${id}-switch`}
          aria-labelledby={id}
          checked={enabled}
          onCheckedChange={(checked) =>
            fetcher.submit({ key: automation.key, enabled: String(checked) }, { method: "post" })
          }
        />
      </label>
    </li>
  );
}
