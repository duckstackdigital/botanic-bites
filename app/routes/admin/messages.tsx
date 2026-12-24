import { Inbox, Mail, Trash2 } from "lucide-react";
import { data, redirect, useFetcher } from "react-router";
import { z } from "zod";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { searchWords } from "~/components/admin/order-format";
import { type ActionResult, useResultToast } from "~/components/admin/order-toast";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { SubmitButton } from "~/components/submit-button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "~/components/ui/accordion";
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
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { formatDateTime } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import type { Route } from "./+types/messages";

const PAGE_SIZE = 25;
const TABS = [
  { value: "open", label: "Open" },
  { value: "handled", label: "Handled" },
];

export function meta() {
  return [{ title: "Messages | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page"))) || 1);
  const handled = url.searchParams.get("status") === "handled";
  let query = db
    .from("contact_messages")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  query = handled ? query.not("handled_at", "is", null) : query.is("handled_at", null);
  for (const word of searchWords(url.searchParams.get("q") ?? ""))
    query = query.or(`name.ilike.%${word}%,email.ilike.%${word}%,message.ilike.%${word}%`);
  const { data: messages, count, error } = await query;
  // Handling the last message on a page leaves that page empty.
  if (error?.code === "PGRST103") {
    url.searchParams.delete("page");
    throw redirect(`/admin/messages?${url.searchParams}`);
  }
  if (error) throw new Error(error.message);
  return { messages, total: count ?? 0, page, handled };
}

const schema = z.object({ intent: z.enum(["handle", "reopen", "delete"]), id: z.uuid() });
const DONE = { handle: "Marked as handled", reopen: "Message reopened", delete: "Message deleted" };

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return data<ActionResult>({ error: "That message could not be found." }, { status: 400 });
  const { intent, id } = parsed.data;
  const table = db.from("contact_messages");
  const { error } =
    intent === "delete"
      ? await table.delete().eq("id", id)
      : await table.update({ handled_at: intent === "handle" ? new Date().toISOString() : null }).eq("id", id);
  if (error) return data<ActionResult>({ error: error.message }, { status: 400 });
  return data<ActionResult>({ ok: DONE[intent] });
}

type Message = Route.ComponentProps["loaderData"]["messages"][number];

function replyLink(message: Message) {
  const first = message.message.replace(/\s+/g, " ").trim();
  const subject = `Re: "${first.length > 50 ? `${first.slice(0, 50)}...` : first}"`;
  const quote = message.message
    .slice(0, 1000)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return `mailto:${message.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`\n\n${quote}`)}`;
}

export default function Messages({ loaderData }: Route.ComponentProps) {
  const { messages, total, page, handled } = loaderData;
  // One fetcher for the list: a row disappears from its tab after the action, and the toast must outlive it.
  const fetcher = useFetcher<ActionResult>();
  useResultToast(fetcher.data);

  return (
    <>
      <PageHeader title="Messages" description="Sent through the contact form on your shop." />
      <ListToolbar placeholder="Search messages" tabs={TABS} />
      {messages.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <Inbox className="text-muted-foreground size-8" strokeWidth={1.25} aria-hidden />
            <EmptyTitle>{handled ? "Nothing handled yet" : "No open messages"}</EmptyTitle>
            <EmptyDescription>
              {handled
                ? "Messages you mark as handled are kept here."
                : "New messages from the contact form will land here."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Accordion type="multiple" className="bg-card rounded-lg border">
          {messages.map((message) => (
            <AccordionItem key={message.id} value={message.id} className="px-4">
              <AccordionTrigger>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex justify-between gap-3">
                    <strong className="truncate">{message.name || message.email}</strong>
                    <span className="text-muted-foreground shrink-0 text-xs font-normal">
                      {formatDateTime(message.created_at)}
                    </span>
                  </span>
                  <span className="text-muted-foreground line-clamp-1 font-normal break-all">{message.message}</span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <p className="break-words whitespace-pre-wrap">{message.message}</p>
                <p className="text-muted-foreground mt-3 break-all">
                  {message.email}
                  {message.phone && `, ${message.phone}`}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild>
                    <a href={replyLink(message)} className="no-underline">
                      <Mail aria-hidden />
                      Reply
                    </a>
                  </Button>
                  <fetcher.Form method="post">
                    <input type="hidden" name="id" value={message.id} />
                    <SubmitButton
                      fetcher={fetcher}
                      variant="outline"
                      name="intent"
                      value={handled ? "reopen" : "handle"}
                    >
                      {handled ? "Reopen" : "Mark as handled"}
                    </SubmitButton>
                  </fetcher.Form>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" className="text-destructive">
                        <Trash2 aria-hidden />
                        Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this message?</AlertDialogTitle>
                        <AlertDialogDescription>
                          The message from {message.name || message.email} is removed for good.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep message</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          onClick={() => fetcher.submit({ intent: "delete", id: message.id }, { method: "post" })}
                        >
                          Delete message
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
