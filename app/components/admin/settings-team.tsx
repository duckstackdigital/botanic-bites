import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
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
import { Button } from "~/components/ui/button";
import { type ActionResult, useResultToast } from "./order-toast";

export type TeamMember = { user_id: string; role: string; email: string; isYou: boolean };

export function Team({ team, readOnly }: { team: TeamMember[]; readOnly: boolean }) {
  const fetcher = useFetcher<ActionResult>();
  const form = useRef<HTMLFormElement>(null);
  useResultToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.ok) form.current?.reset();
  }, [fetcher.data]);

  return (
    <div className="grid gap-4">
      <ul className="bg-card divide-y rounded-lg border">
        {team.map((member) => (
          <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="break-all">{member.email}</p>
              <p className="text-muted-foreground text-sm">
                {member.role === "owner" ? "Owner" : "Staff"}
                {member.isYou && ", this is you"}
              </p>
            </div>
            {!readOnly && !member.isYou && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" className="text-destructive">
                    Remove
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove this person?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {member.email} loses access to the admin straight away.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() =>
                        fetcher.submit({ intent: "staff-remove", user_id: member.user_id }, { method: "post" })
                      }
                    >
                      Remove
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </li>
        ))}
      </ul>

      {!readOnly && (
        <fetcher.Form ref={form} method="post" className="bg-card grid gap-3 rounded-lg border p-4">
          <h2 className="text-lg font-medium">Add someone</h2>
          <FormField
            label="Their email"
            name="email"
            type="email"
            required
            hint="They need an account on your shop first. They get staff access: orders, products and mail, but not settings."
          />
          <SubmitButton fetcher={fetcher} name="intent" value="staff-add" className="sm:justify-self-start">
            Add to team
          </SubmitButton>
        </fetcher.Form>
      )}
    </div>
  );
}
