import { Link, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { MailroomNav } from "~/components/admin/mailroom-nav";
import { MailStatus } from "~/components/admin/mailroom-parts";
import { getOrderPrefix } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { Button } from "~/components/ui/button";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { flushOutbox } from "~/lib/email/outbox.server";
import { formatDateTime } from "~/lib/format";
import { parseForm } from "~/lib/forms.server";
import { leaveMissingPage, pageNumber } from "~/lib/paging.server";
import { createServiceClient, must } from "~/lib/supabase.server";
import type { Route } from "./+types/sent";

const PAGE_SIZE = 30;
const STATUSES = ["sent", "queued", "failed", "skipped"];

export function meta() {
  return [{ title: "Sent emails | Admin" }];
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const wanted = url.searchParams.get("status") ?? "all";
  const status = STATUSES.includes(wanted) ? wanted : "all";
  const page = pageNumber(url);
  const search = (url.searchParams.get("q") ?? "").replace(/[%*\\]/g, " ").trim();
  // A row being sent right now still counts as waiting.
  const group = (value: string) => (value === "queued" ? ["queued", "sending"] : [value]);

  let query = db
    .from("email_outbox")
    .select(
      "id, to_email, status, last_error, send_after, sent_at, created_at, order_id, orders(number), email_automations(name)",
      {
        count: "exact",
      },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status !== "all") query = query.in("status", group(status));
  if (search) query = query.ilike("to_email", `%${search}%`);

  const [prefix, result, failed] = await Promise.all([
    getOrderPrefix(db),
    query,
    db.from("email_outbox").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  leaveMissingPage(url, result.error);
  return {
    page,
    status,
    search,
    total: result.count ?? 0,
    failed: failed.count ?? 0,
    rows: must(result).map((row) => ({
      id: row.id,
      to: String(row.to_email),
      name: row.email_automations?.name ?? "Email",
      status: row.status === "sending" ? "queued" : row.status,
      order: row.order_id && row.orders ? { id: row.order_id, label: `${prefix}${row.orders.number}` } : null,
      error: row.status === "sent" ? null : row.last_error,
      when: row.sent_at ?? (row.status === "queued" ? row.send_after : row.created_at),
    })),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const { staffRole } = context.get(sessionContext);
  const { env, ctx } = context.get(cloudflareContext);
  if (!staffRole) throw new Response("Not found", { status: 404 });
  const parsed = parseForm(z.object({ id: z.uuid() }), await request.formData());
  if (!parsed.ok) return { error: "That email could not be found." };
  // Staff may only read the outbox, so the retry is written with the server's key.
  const changed = must(
    await createServiceClient(env)
      .from("email_outbox")
      .update({ status: "queued", attempts: 0, send_after: new Date().toISOString(), locked_at: null })
      .eq("id", parsed.data.id)
      .eq("status", "failed")
      .select("id"),
  );
  if (!changed.length) return { error: "That email is no longer marked as failed." };
  ctx.waitUntil(flushOutbox(env));
  return { message: "Email queued again" };
}

export default function SentEmails({ loaderData }: Route.ComponentProps) {
  const { rows, page, total, failed, status, search } = loaderData;
  const retry = useFetcher<typeof action>();
  useActionToast(retry.data);
  return (
    <>
      <MailroomNav />
      <PageHeader title="Sent emails" description="Automated emails. Campaign results are on each campaign." />
      <ListToolbar
        placeholder="Search by email address"
        tabs={[
          { value: "all", label: "All" },
          { value: "sent", label: "Sent" },
          { value: "queued", label: "Queued" },
          { value: "failed", label: "Failed", count: failed },
          { value: "skipped", label: "Skipped" },
        ]}
      />
      <DataList
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          { header: "To", primary: true, cell: (row) => <span className="wrap-anywhere">{row.to}</span> },
          { header: "Email", phone: "meta", cell: (row) => row.name },
          {
            header: "Order",
            phone: "end",
            cell: (row) =>
              row.order && (
                <Link to={`/admin/orders/${row.order.id}`} className="inline-flex min-h-11 items-center underline">
                  {row.order.label}
                </Link>
              ),
          },
          {
            header: "Status",
            phone: "badge",
            cell: (row) => (
              <div className="grid justify-items-start gap-1">
                <MailStatus status={row.status} />
                {row.error && <p className="text-muted-foreground max-w-xs text-sm break-words">{row.error}</p>}
              </div>
            ),
          },
          { header: "When", phone: "meta", cell: (row) => formatDateTime(row.when) },
          {
            header: "Actions",
            phone: "action",
            cell: (row) =>
              row.status === "failed" && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={retry.state !== "idle"}
                  aria-label={`Retry email to ${row.to}`}
                  onClick={() => retry.submit({ id: row.id }, { method: "post" })}
                >
                  Retry
                </Button>
              ),
          },
        ]}
        empty={
          search || status !== "all" ? (
            <EmptyList icon="mail" title="Nothing here" text="No emails match this filter." />
          ) : (
            <EmptyList
              icon="mail"
              title="No emails yet"
              text="Order updates and sign-up emails are listed here once they go out."
            />
          )
        }
      />
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
