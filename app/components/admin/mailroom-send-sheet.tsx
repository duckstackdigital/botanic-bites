import { useState } from "react";
import { ConfirmAction } from "~/components/admin/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "~/components/ui/sheet";
import { toLocalInput } from "~/lib/format";

type Props = {
  problems: string[];
  audience: string;
  people: string;
  count: number;
  subject: string;
  /** The audience is still being counted. */
  counting: boolean;
  busy: boolean;
  onTest: () => void;
  onSend: () => void;
  onSchedule: (scheduledAt: string) => void;
};

export function SendSheet({ problems, audience, people, count, subject, counting, busy, ...on }: Props) {
  const [scheduledAt, setScheduledAt] = useState("");
  const blocked = busy || problems.length > 0;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button">Send or schedule</Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="mx-auto max-h-[85svh] max-w-lg gap-0 overflow-y-auto rounded-t-xl">
        <SheetHeader>
          <SheetTitle>Send or schedule</SheetTitle>
          <SheetDescription role="status">
            {counting ? "Counting who will get this." : `Goes to ${audience}, ${people}.`}
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {problems.length > 0 && (
            <Alert>
              <AlertTitle>Before you can send</AlertTitle>
              <AlertDescription>
                <ul>
                  {problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          <Button type="button" variant="outline" disabled={busy} onClick={on.onTest}>
            Send test to me
          </Button>
          <ConfirmAction
            trigger={
              <Button type="button" disabled={blocked || counting || count === 0}>
                Send now
              </Button>
            }
            title={`Send to ${audience} (${people})?`}
            description={`"${subject}" goes out straight away. Emails that have gone out cannot be recalled.`}
            action={`Send to ${people}`}
            onConfirm={on.onSend}
          />
          <div className="grid gap-2 border-t pt-4">
            <Label htmlFor="scheduledAt">Schedule for later (South African time)</Label>
            <Input
              id="scheduledAt"
              type="datetime-local"
              value={scheduledAt}
              min={toLocalInput(new Date().toISOString())}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              disabled={blocked || !scheduledAt}
              onClick={() => on.onSchedule(scheduledAt)}
            >
              Schedule campaign
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
