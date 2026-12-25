import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { formatDate } from "~/lib/format";
import { type ActionResult, useActionToast } from "./action-toast";
import { ConfirmAction } from "./confirm-action";

export type TeamMember = { user_id: string; role: string; email: string; isYou: boolean };
export type PendingInvite = { id: string; email: string; expiresAt: string };

export function Team({ team, invites }: { team: TeamMember[]; invites: PendingInvite[] }) {
  const fetcher = useFetcher<ActionResult & { errors?: Record<string, string> }>();
  const form = useRef<HTMLFormElement>(null);
  useActionToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.message) form.current?.reset();
  }, [fetcher.data]);
  const send = (values: Record<string, string>) => fetcher.submit(values, { method: "post" });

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
            {!member.isYou && (
              <ConfirmAction
                trigger={
                  <Button variant="ghost" className="text-destructive">
                    Remove
                  </Button>
                }
                title="Remove this person?"
                description={`${member.email} loses access to the admin straight away.`}
                action="Remove"
                destructive
                onConfirm={() => send({ intent: "staff-remove", user_id: member.user_id })}
              />
            )}
          </li>
        ))}
        {invites.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="break-all">{invite.email}</p>
              <p className="text-muted-foreground text-sm">Invited, link works until {formatDate(invite.expiresAt)}</p>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" onClick={() => send({ intent: "staff-invite", email: invite.email })}>
                Send again
              </Button>
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => send({ intent: "invite-cancel", id: invite.id })}
              >
                Cancel invite
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <fetcher.Form ref={form} method="post" className="bg-card grid gap-3 rounded-lg border p-4">
        <h2 className="text-lg font-medium">Invite someone</h2>
        <FormField
          label="Their email"
          name="email"
          type="email"
          required
          error={fetcher.data?.errors?.email}
          hint="They get an email with a link to create a password. Staff can work with orders, products and mail, but not settings."
        />
        <SubmitButton fetcher={fetcher} name="intent" value="staff-invite" className="sm:justify-self-start">
          Send invite
        </SubmitButton>
      </fetcher.Form>
    </div>
  );
}
