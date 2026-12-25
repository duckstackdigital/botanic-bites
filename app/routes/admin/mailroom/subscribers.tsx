import Papa from "papaparse";
import { data, useSearchParams } from "react-router";
import { z } from "zod";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { MailroomNav } from "~/components/admin/mailroom-nav";
import { MailStatus } from "~/components/admin/mailroom-parts";
import { AddSubscriber, SubscriberMenu, type SubscriberResult } from "~/components/admin/mailroom-subscriber-actions";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { Download } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { leaveMissingPage, pageNumber } from "~/lib/paging.server";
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
  const page = pageNumber(url);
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
  leaveMissingPage(url, result.error);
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

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const { env } = context.get(cloudflareContext);
  const parsed = parseForm(actionSchema, await request.formData());
  if (!parsed.ok) return data({ errors: parsed.errors } satisfies SubscriberResult, { status: 400 });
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
      ? ({ ok: true, message: "Subscriber added" } satisfies SubscriberResult)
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
    return { ok: true, message: "Tags saved" } satisfies SubscriberResult;
  }

  must(
    await db
      .from("subscribers")
      .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
      .eq("id", input.id)
      .select("id"),
  );
  return { ok: true, message: "Unsubscribed" } satisfies SubscriberResult;
}

export default function Subscribers({ loaderData }: Route.ComponentProps) {
  const { rows, tabs, page, total, search } = loaderData;
  const [params] = useSearchParams();
  const exportParams = new URLSearchParams(params);
  exportParams.delete("page");
  exportParams.set("export", "1");

  return (
    <>
      <MailroomNav />
      <PageHeader
        title="Subscribers"
        description="People who can get your campaigns."
        actions={
          <>
            <AddSubscriber />
            <Button asChild variant="outline">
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
              <span className="wrap-anywhere">
                {row.email}
                {row.first_name && <span className="text-muted-foreground block text-sm">{row.first_name}</span>}
              </span>
            ),
          },
          { header: "Status", phone: "badge", cell: (row) => <MailStatus status={row.status} /> },
          { header: "Tags", phone: "meta", cell: (row) => row.tags.join(", ") || null },
          { header: "Added", cell: (row) => formatDate(row.created_at) },
          { header: "Actions", phone: "action", cell: (row) => <SubscriberMenu subscriber={row} /> },
        ]}
        empty={
          search ? (
            <EmptyList icon="users" title="Nobody matches" text="Check the spelling, or look in another tab." />
          ) : (
            <EmptyList
              icon="users"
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
