import { Inbox } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { toast } from "sonner";
import { StatusBadge, type StatusTone } from "~/components/admin/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";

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

export function EmptyList({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <Empty className="bg-card border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Inbox aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}

type ConfirmProps = {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  action: string;
  destructive?: boolean;
  onConfirm: () => void;
};

export function Confirm({ trigger, title, description, action, destructive, onConfirm }: ConfirmProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Go back</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Shows the outcome an action sends back as `message` or `error`. */
export function useActionToast(result: { message?: string; error?: string } | undefined) {
  useEffect(() => {
    if (result?.message) toast.success(result.message);
    if (result?.error) toast.error(result.error);
  }, [result]);
}
