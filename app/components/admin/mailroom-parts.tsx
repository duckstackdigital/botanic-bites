import { StatusBadge, type StatusTone } from "~/components/admin/status-badge";

const STATUSES: Record<string, [StatusTone, string]> = {
  draft: ["neutral", "Draft"],
  scheduled: ["info", "Scheduled"],
  sending: ["warning", "Sending"],
  paused: ["warning", "Paused"],
  sent: ["success", "Sent"],
  cancelled: ["neutral", "Cancelled"],
  queued: ["info", "Queued"],
  failed: ["danger", "Failed"],
  skipped: ["neutral", "Skipped"],
  pending: ["warning", "Not confirmed"],
  subscribed: ["success", "Subscribed"],
  unsubscribed: ["neutral", "Unsubscribed"],
  bounced: ["danger", "Bounced"],
  complained: ["danger", "Marked as spam"],
};

export function MailStatus({ status }: { status: string }) {
  const [tone, label] = STATUSES[status] ?? ["neutral", status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
