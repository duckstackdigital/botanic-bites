import { Download, Plus } from "lucide-react";
import Papa from "papaparse";
import { type ReactNode, useEffect, useState } from "react";
import { data, useFetcher, useSearchParams } from "react-router";
import { z } from "zod";
import { DataList } from "~/components/admin/data-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { Confirm, EmptyList, MailStatus, useActionToast } from "~/components/admin/mailroom-parts";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { FormField } from "~/components/form-field";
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
import { Label } from "~/components/ui/label";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { createServiceClient, type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/subscribers";

const PAGE_SIZE = 30;
const STATUSES = ["subscribed", "pending", "unsubscribed", "bounced", "complained"] as const;
const TAB_LABELS = ["Subscribed", "Not confirmed", "Unsubscribed", "Bounced", "Spam reports"];

export function meta() {
  return [{ title: "Subscribers | Admin" }];
}

function filtered(db: Db, params: URLSearchParams) {
  const wanted = params.get("status") as (typeof STATUSES)[number];
  const status = STATUSES.includes(wanted) ? wanted : "all";
  const search = (params.get("q") ?? "").replace(/[,()%*\\]/g, " ").trim();
  let query = db
    .from("subscribers")
    .select("id, email, first_name, status, source, tags, consent_at, unsubscribed_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id");
  if (status !== "all") query = query.eq("status", status);
  if (search) query = query.or(`email.ilike.%${search}%,first_name.ilike.%${search}%`);
  return { query, status, search };
}

/** A download, not a page, so it is answered before the page would render. */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, url, context }, next) => {
    if (request.method !== "GET" || url.searchParams.get("export") !== "1") return next();
    const { db, staffRole } = context.get(sessionContext);
    if (!staffRole) throw new Response("Not found", { status: 404 });
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const batch = must(await filtered(db, url.searchParams).query.range(from, from + 999));
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
    const csv = Papa.unparse(
      rows.map((row) => ({
        email: row.email,
        first_name: row.first_name,
        status: row.status,
        source: row.source,
        tags: row.tags.join(", "),
        consented_at: row.consent_at ?? "",
        unsubscribed_at: row.unsubscribed_at ?? "",
        added_at: row.created_at,
      })),
      // Stops a cell such as "=HYPERLINK(...)" running when the file is opened in a spreadsheet.
      { escapeFormulae: true },
    );
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  },
];

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const { query, status, search } = filtered(db, url.searchParams);
  const count = (value?: string) => {
    const head = db.from("subscribers").select("id", { count: "exact", head: true });
    return value ? head.eq("status", value) : head;
  };
  const [result, all, ...counts] = await Promise.all([
    query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    count(),
    ...STATUSES.map(count),
  ]);
  return {
    page,
    status,
    search,
    total: result.count ?? 0,
    rows: must(result).map((row) => ({ ...row, email: String(row.email) })),
    tabs: [
      { value: "all", label: "All", count: all.count ?? 0 },
      ...STATUSES.map((value, index) => ({ value, label: TAB_LABELS[index], count: counts[index].count ?? 0 })),
    ],
  };
}

const actionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("add"),
    email: z.email("Enter a valid email address").max(254),
    firstName: z.string().trim().max(80).default(""),
    consent: z.literal("on", { error: "Tick the box to confirm they agreed" }),
  }),
  z.object({ intent: z.literal("tags"), id: z.uuid(), tags: z.string().max(500) }),
  z.object({ intent: z.literal("unsubscribe"), id: z.uuid() }),
]);

type Result = { ok?: boolean; message?: string; error?: string; errors?: FieldErrors };

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const parsed = parseForm(actionSchema, await request.formData());
  if (!parsed.ok) return data({ errors: parsed.errors } satisfies Result, { status: 400 });
  const input = parsed.data;

  if (input.intent === "add") {
    // Recording consent is reserved for the server's own key.
    const { error } = await createServiceClient(env).rpc("subscribe", {
      p_email: input.email.toLowerCase(),
      p_first_name: input.firstName,
      p_source: "admin",
      p_confirmed: true,
    });
    if (error) throw new Error(error.message);
    const row = must(await db.from("subscribers").select("status").eq("email", input.email).single());
    return row.status === "subscribed"
      ? ({ ok: true, message: "Subscriber added" } satisfies Result)
      : data({ error: "This address reported our email as spam, so it stays off the list." }, { status: 400 });
  }

  if (input.intent === "tags") {
    const tags = [
      ...new Set(
        input.tags
          .split(",")
          .map((tag) => tag.trim().slice(0, 60))
          .filter(Boolean),
      ),
    ];
    must(await db.from("subscribers").update({ tags }).eq("id", input.id).select("id"));
    return { ok: true, message: "Tags saved" } satisfies Result;
  }

  must(
    await db
      .from("subscribers")
      .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
      .eq("id", input.id)
      .select("id"),
  );
  return { ok: true, message: "Unsubscribed" } satisfies Result;
}

type SubscriberRow = Route.ComponentProps["loaderData"]["rows"][number];

export default function Subscribers({ loaderData }: Route.ComponentProps) {
  const { rows, tabs, page, total, search } = loaderData;
  const [params] = useSearchParams();
  const exportParams = new URLSearchParams(params);
  exportParams.delete("page");
  exportParams.set("export", "1");

  return (
    <>
      <PageHeader
        title="Subscribers"
        description="People who can get your campaigns."
        actions={
          <>
            <AddSubscriber />
            <Button asChild variant="outline" className="h-11 md:h-9">
              <a href={`/admin/mailroom/subscribers?${exportParams}`} download>
                <Download aria-hidden />
                Export CSV
              </a>
            </Button>
          </>
        }
      />
      <ListToolbar placeholder="Search by email or name" tabs={tabs} />
      <DataList
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          {
            header: "Subscriber",
            primary: true,
            cell: (row) => (
              <span className="break-all">
                {row.email}
                {row.first_name && <span className="text-muted-foreground block text-sm">{row.first_name}</span>}
              </span>
            ),
          },
          { header: "Status", cell: (row) => <MailStatus status={row.status} /> },
          { header: "Tags", cell: (row) => row.tags.join(", ") || <span className="text-muted-foreground">None</span> },
          { header: "Added", cell: (row) => formatDate(row.created_at) },
          { header: "Actions", cell: (row) => <RowActions row={row} /> },
        ]}
        empty={
          search ? (
            <EmptyList title="Nobody matches" text="Check the spelling, or look in another tab." />
          ) : (
            <EmptyList
              title="Nobody here yet"
              text="People appear here when they sign up in the shop. You can also add someone who asked you to."
            />
          )
        }
      />
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}

/** A dialog holding one small form, which closes itself once saved. */
function FormDialog(props: {
  trigger: ReactNode;
  title: string;
  description: string;
  children: (fetcher: ReturnType<typeof useFetcher<Result>>) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const fetcher = useFetcher<Result>();
  useActionToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.ok) setOpen(false);
  }, [fetcher.data]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent>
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

function AddSubscriber() {
  return (
    <FormDialog
      title="Add subscriber"
      description="Only add people who asked to hear from you."
      trigger={
        <Button className="h-11 md:h-9">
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

function RowActions({ row }: { row: SubscriberRow }) {
  const fetcher = useFetcher<Result>();
  useActionToast(fetcher.data);
  return (
    <div className="flex flex-wrap gap-1">
      <FormDialog
        title="Edit tags"
        description={row.email}
        trigger={
          <Button variant="outline" size="sm" className="h-11 md:h-8" aria-label={`Edit tags for ${row.email}`}>
            Edit tags
          </Button>
        }
      >
        {(tagFetcher) => (
          <>
            <input type="hidden" name="intent" value="tags" />
            <input type="hidden" name="id" value={row.id} />
            <FormField label="Tags" name="tags" defaultValue={row.tags.join(", ")} hint="Separate tags with commas." />
            <SubmitButton fetcher={tagFetcher}>Save tags</SubmitButton>
          </>
        )}
      </FormDialog>
      {(row.status === "subscribed" || row.status === "pending") && (
        <Confirm
          trigger={
            <Button
              variant="ghost"
              size="sm"
              className="h-11 md:h-8"
              disabled={fetcher.state !== "idle"}
              aria-label={`Unsubscribe ${row.email}`}
            >
              Unsubscribe
            </Button>
          }
          title="Unsubscribe this person?"
          description={`${row.email} will stop getting marketing emails.`}
          action="Unsubscribe"
          destructive
          onConfirm={() => fetcher.submit({ intent: "unsubscribe", id: row.id }, { method: "post" })}
        />
      )}
    </div>
  );
}
