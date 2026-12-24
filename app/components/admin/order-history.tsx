import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import type { OrderResult } from "~/lib/admin-orders.server";
import type { Tables } from "~/lib/database.types";
import { formatDate, formatDateTime } from "~/lib/format";
import { useActionToast } from "./action-toast";
import { Panel } from "./order-panels";

export type OrderEmail = {
  id: string;
  automation_key: string;
  status: string;
  sent_at: string | null;
  send_after: string;
  email_automations: { name: string } | null;
};

function emailState(email: OrderEmail) {
  if (email.status === "sent" && email.sent_at) return `sent ${formatDateTime(email.sent_at)}`;
  if (email.status === "failed") return "failed to send";
  if (email.status === "skipped") return "not sent";
  return new Date(email.send_after) > new Date() ? `goes out ${formatDate(email.send_after)}` : "sending now";
}

export function EmailsPanel({ emails, className }: { emails: OrderEmail[]; className?: string }) {
  return (
    <Panel title="Emails to the customer" className={className}>
      {emails.length === 0 ? (
        <p className="text-muted-foreground text-sm">No emails for this order yet.</p>
      ) : (
        <ul className="divide-y text-sm">
          {emails.map((email) => (
            <li key={email.id} className="py-2 first:pt-0 last:pb-0">
              {email.email_automations?.name ?? email.automation_key},{" "}
              <span className={email.status === "failed" ? "text-destructive" : "text-muted-foreground"}>
                {emailState(email)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function TimelinePanel({ events, className }: { events: Tables<"order_events">[]; className?: string }) {
  const fetcher = useFetcher<OrderResult>();
  const form = useRef<HTMLFormElement>(null);
  useActionToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.message) form.current?.reset();
  }, [fetcher.data]);

  return (
    <Panel title="Timeline" className={className}>
      <fetcher.Form ref={form} method="post" className="grid gap-2">
        <FormField label="Add a note" name="message" multiline required rows={2} />
        <SubmitButton fetcher={fetcher} name="intent" value="note" variant="outline" className="justify-self-start">
          Add note
        </SubmitButton>
      </fetcher.Form>
      <ol className="mt-4 divide-y text-sm">
        {events.map((event) => (
          <li key={event.id} className="py-2">
            <p className="break-words whitespace-pre-wrap">{event.message}</p>
            <p className="text-muted-foreground">
              {event.kind === "note" && "Note, "}
              {formatDateTime(event.created_at)}
            </p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
