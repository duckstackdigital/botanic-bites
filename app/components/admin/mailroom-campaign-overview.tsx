import { useEffect } from "react";
import { useFetcher, useRevalidator } from "react-router";
import { ConfirmAction } from "~/components/admin/confirm-action";
import type { EditorResult } from "~/components/admin/mailroom-campaign-editor";
import { EmailPreview } from "~/components/admin/mailroom-preview";
import { Copy } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { formatDateTime, pluralise } from "~/lib/format";

type Stats = Partial<
  Record<
    "recipients" | "sent" | "delivered" | "opened" | "clicked" | "bounced" | "complained" | "failed" | "waiting",
    number | null
  >
>;

type Props = {
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
  preview: { subject: string; html: string };
  stats: Stats | null;
  fetcherKey: string;
};

/** A campaign that can no longer be edited: how it did, what it says, and what can still be done. */
export function CampaignOverview({ status, scheduledAt, startedAt, preview, stats, fetcherKey }: Props) {
  const fetcher = useFetcher<EditorResult>({ key: fetcherKey });
  const { revalidate } = useRevalidator();
  useEffect(() => {
    if (status !== "sending") return;
    const timer = setInterval(() => void revalidate(), 5000);
    return () => clearInterval(timer);
  }, [status, revalidate]);

  const run = (intent: string) => fetcher.submit({ intent }, { method: "post" });
  const busy = fetcher.state !== "idle";

  return (
    <div className="grid gap-6">
      {status === "scheduled" ? (
        <p>Sends {scheduledAt && formatDateTime(scheduledAt)}.</p>
      ) : (
        <Results status={status} startedAt={startedAt} stats={stats} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {status === "scheduled" && (
          <Button variant="outline" disabled={busy} onClick={() => run("unschedule")}>
            Unschedule and edit
          </Button>
        )}
        {status === "sending" && (
          <Button variant="outline" disabled={busy} onClick={() => run("pause")}>
            Pause sending
          </Button>
        )}
        {status === "paused" && (
          <Button disabled={busy} onClick={() => run("resume")}>
            Resume sending
          </Button>
        )}
        {(status === "sending" || status === "paused") && (
          <ConfirmAction
            trigger={
              <Button variant="ghost" disabled={busy}>
                Cancel campaign
              </Button>
            }
            title="Cancel this campaign?"
            description={`${pluralise(stats?.waiting ?? 0, "email")} not yet sent will never go out. This cannot be undone.`}
            action="Cancel campaign"
            destructive
            onConfirm={() => run("cancel")}
          />
        )}
        <Button variant="ghost" disabled={busy} onClick={() => run("duplicate")}>
          <Copy aria-hidden />
          Duplicate
        </Button>
      </div>

      <EmailPreview subject={preview.subject} html={preview.html} />
    </div>
  );
}

function Results({ status, startedAt, stats }: Pick<Props, "status" | "startedAt" | "stats">) {
  const sent = stats?.sent ?? 0;
  const recipients = stats?.recipients ?? 0;
  const running = status === "sending" || status === "paused";
  const trouble = (
    [
      ["Bounced", stats?.bounced],
      ["Marked as spam", stats?.complained],
      ["Failed", stats?.failed],
    ] as const
  ).filter(([, value]) => value);
  const headline = {
    sending: `Sending: ${sent} of ${recipients}`,
    paused: `Paused: ${sent} of ${recipients} sent`,
    cancelled: `Cancelled after ${sent} of ${recipients} went out.`,
  }[status];

  return (
    <section aria-label="Results" className="bg-card grid gap-4 rounded-lg border p-4">
      <p className="font-heading text-lg font-medium">
        {headline ??
          `Sent to ${pluralise(sent, "person", "people")}${startedAt ? `, ${formatDateTime(startedAt)}` : ""}.`}
      </p>
      {running && (
        <Progress
          aria-label="Sending progress"
          value={recipients ? (sent / recipients) * 100 : 0}
          className="[&_[data-slot=progress-indicator]]:transition-transform [&_[data-slot=progress-indicator]]:duration-200"
        />
      )}
      <dl className="grid grid-cols-3 gap-3">
        {(
          [
            ["Delivered", stats?.delivered],
            ["Opened", stats?.opened],
            ["Clicked", stats?.clicked],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd className="tabular-nums">
              <span className="font-heading block text-2xl font-medium">
                {sent ? Math.round(((value ?? 0) / sent) * 100) : 0}%
              </span>
              <span className="text-muted-foreground text-sm">{pluralise(value ?? 0, "email")}</span>
            </dd>
          </div>
        ))}
      </dl>
      {trouble.length > 0 && (
        <p className="text-sm">{trouble.map(([label, value]) => `${label}: ${value}`).join(" · ")}</p>
      )}
      <p className="text-muted-foreground text-sm">
        Opens are approximate: some mail apps hide them and others report them without being read.
      </p>
    </section>
  );
}
