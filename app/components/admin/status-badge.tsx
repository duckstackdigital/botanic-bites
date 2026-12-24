import type { ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONES: Record<StatusTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-accent text-accent-foreground",
};

export function StatusBadge({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", TONES[tone])}>
      {children}
    </Badge>
  );
}

type Label = [StatusTone, string];

const PAYMENT: Record<string, Label> = {
  pending: ["warning", "Awaiting payment"],
  paid: ["success", "Paid"],
  partially_refunded: ["info", "Partly refunded"],
  refunded: ["neutral", "Refunded"],
};

const FULFILMENT: Record<string, Label> = {
  unfulfilled: ["warning", "Unfulfilled"],
  ready_for_pickup: ["info", "Ready for pickup"],
  shipped: ["info", "Shipped"],
  delivered: ["success", "Delivered"],
};

function badge(labels: Record<string, Label>, status: string) {
  const [tone, text] = labels[status] ?? (["neutral", status] satisfies Label);
  return <StatusBadge tone={tone}>{text}</StatusBadge>;
}

export const orderPaymentBadge = (status: string) => badge(PAYMENT, status);
export const orderFulfilmentBadge = (status: string) => badge(FULFILMENT, status);
