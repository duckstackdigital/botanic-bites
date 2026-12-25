import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { useActionToast } from "~/components/admin/action-toast";
import { ConfirmAction } from "~/components/admin/confirm-action";
import { FormField } from "~/components/form-field";
import { Ellipsis, Plus } from "~/components/icons";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Label } from "~/components/ui/label";
import type { FieldErrors } from "~/lib/forms.server";

export type SubscriberResult = { ok?: boolean; message?: string; error?: string; errors?: FieldErrors };

/** A dialog holding one small form, which closes itself once saved. */
function FormDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
  title: string;
  description: string;
  children: (fetcher: ReturnType<typeof useFetcher<SubscriberResult>>) => ReactNode;
}) {
  const fetcher = useFetcher<SubscriberResult>();
  useActionToast(fetcher.data);
  const { onOpenChange } = props;
  const close = useRef(onOpenChange);
  close.current = onOpenChange;
  useEffect(() => {
    if (fetcher.data?.ok) close.current(false);
  }, [fetcher.data]);
  return (
    <Dialog open={props.open} onOpenChange={onOpenChange}>
      {props.trigger && <DialogTrigger asChild>{props.trigger}</DialogTrigger>}
      <DialogContent onCloseAutoFocus={props.onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        <fetcher.Form method="post" className="grid gap-4" noValidate>
          {props.children(fetcher)}
        </fetcher.Form>
      </DialogContent>
    </Dialog>
  );
}

export function AddSubscriber() {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Add subscriber"
      description="Only add people who asked to hear from you."
      trigger={
        <Button>
          <Plus aria-hidden />
          Add subscriber
        </Button>
      }
    >
      {(fetcher) => (
        <>
          <input type="hidden" name="intent" value="add" />
          <FormField
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            required
            error={fetcher.data?.errors?.email}
          />
          <FormField label="First name" name="firstName" autoComplete="off" />
          <div className="grid gap-1">
            <Label className="flex min-h-11 items-start gap-3 leading-snug font-normal">
              <Checkbox name="consent" className="mt-0.5" />
              This person agreed to receive marketing emails from us.
            </Label>
            {fetcher.data?.errors?.consent && (
              <p role="alert" className="text-destructive text-sm">
                {fetcher.data.errors.consent}
              </p>
            )}
          </div>
          <SubmitButton fetcher={fetcher}>Add subscriber</SubmitButton>
        </>
      )}
    </FormDialog>
  );
}

type Subscriber = { id: string; email: string; status: string; tags: string[] };

export function SubscriberMenu({ subscriber }: { subscriber: Subscriber }) {
  const fetcher = useFetcher<SubscriberResult>();
  useActionToast(fetcher.data);
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const ask = useRef<HTMLButtonElement>(null);
  // While a dialog is opening, the closing menu must not take the focus back.
  const opening = useRef(false);
  const canUnsubscribe = subscriber.status === "subscribed" || subscriber.status === "pending";

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button ref={button} variant="ghost" size="icon" aria-label={`Actions for ${subscriber.email}`}>
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(event) => {
            if (opening.current) event.preventDefault();
            opening.current = false;
          }}
        >
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => {
              opening.current = true;
              setEditing(true);
            }}
          >
            Edit tags
          </DropdownMenuItem>
          {canUnsubscribe && (
            <DropdownMenuItem
              className="min-h-11"
              disabled={fetcher.state !== "idle"}
              onSelect={() => {
                opening.current = true;
                ask.current?.click();
              }}
            >
              Unsubscribe
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          button.current?.focus();
        }}
        title="Edit tags"
        description={subscriber.email}
      >
        {(tagFetcher) => (
          <>
            <input type="hidden" name="intent" value="tags" />
            <input type="hidden" name="id" value={subscriber.id} />
            <FormField
              label="Tags"
              name="tags"
              defaultValue={subscriber.tags.join(", ")}
              hint="Separate tags with commas."
            />
            <SubmitButton fetcher={tagFetcher}>Save tags</SubmitButton>
          </>
        )}
      </FormDialog>
      {canUnsubscribe && (
        <ConfirmAction
          trigger={<button ref={ask} type="button" tabIndex={-1} aria-label="Unsubscribe" className="sr-only" />}
          title="Unsubscribe this person?"
          description={`${subscriber.email} will stop getting marketing emails.`}
          action="Unsubscribe"
          destructive
          onConfirm={() => fetcher.submit({ intent: "unsubscribe", id: subscriber.id }, { method: "post" })}
        />
      )}
    </>
  );
}
