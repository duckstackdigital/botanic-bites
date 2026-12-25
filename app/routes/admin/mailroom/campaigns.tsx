import { Link } from "react-router";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { MailroomNav } from "~/components/admin/mailroom-nav";
import { MailStatus } from "~/components/admin/mailroom-parts";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { Plus } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { readAudience } from "~/lib/email/blocks";
import { formatDateTime } from "~/lib/format";
import { leaveMissingPage, pageNumber } from "~/lib/paging.server";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/campaigns";

const PAGE_SIZE = 20;
const TABS = {
  drafts: { label: "Drafts", statuses: ["draft"] },
  scheduled: { label: "Scheduled", statuses: ["scheduled"] },
  sent: { label: "Sent", statuses: ["sending", "paused", "sent", "cancelled"] },
};
type Tab = keyof typeof TABS;

export function meta() {
  return [{ title: "Campaigns | Admin" }];
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const wanted = url.searchParams.get("status") ?? "drafts";
  const tab: Tab = Object.hasOwn(TABS, wanted) ? (wanted as Tab) : "drafts";
  const page = pageNumber(url);
  const search = (url.searchParams.get("q") ?? "").replace(/[,()%_*\\]/g, " ").trim();

  let query = db
    .from("campaigns")
    .select("id, name, subject, status, audience, scheduled_at, started_at, updated_at", { count: "exact" })
    .in("status", TABS[tab].statuses)
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (search) query = query.or(`name.ilike.%${search}%,subject.ilike.%${search}%`);

  const [result, ...counts] = await Promise.all([
    query,
    ...Object.values(TABS).map(({ statuses }) =>
      db.from("campaigns").select("id", { count: "exact", head: true }).in("status", statuses),
    ),
  ]);
  leaveMissingPage(url, result.error);
  const rows = must(result);
  const stats = rows.length
    ? must(
        await db
          .from("campaign_stats")
          .select("*")
          .in(
            "campaign_id",
            rows.map((row) => row.id),
          ),
      )
    : [];
  const byId = new Map(stats.map((stat) => [stat.campaign_id, stat]));

  return {
    tab,
    page,
    search,
    total: result.count ?? 0,
    tabs: Object.entries(TABS).map(([value, { label }], index) => ({ value, label, count: counts[index].count ?? 0 })),
    rows: rows.map((row) => {
      const stat = byId.get(row.id);
      const audience = readAudience(row.audience);
      const sent = stat?.sent ?? 0;
      const rate = (value: number | null | undefined) => (sent ? `${Math.round(((value ?? 0) / sent) * 100)}%` : "–");
      return {
        id: row.id,
        title: row.name || row.subject || "Untitled campaign",
        status: row.status,
        audience: {
          all: "All subscribers",
          customers: "Customers",
          never_ordered: "Never ordered",
          tag: audience.type === "tag" ? `Tag: ${audience.tag}` : "",
        }[audience.type],
        date: row.scheduled_at && row.status === "scheduled" ? row.scheduled_at : (row.started_at ?? row.updated_at),
        sent,
        openRate: rate(stat?.opened),
        clickRate: rate(stat?.clicked),
      };
    }),
  };
}

export default function Campaigns({ loaderData }: Route.ComponentProps) {
  const { rows, tabs, tab, page, total, search } = loaderData;
  const newButton = (
    <Button asChild>
      <Link to="/admin/mailroom/campaigns/new">
        <Plus aria-hidden />
        New campaign
      </Link>
    </Button>
  );
  return (
    <>
      <MailroomNav />
      <PageHeader title="Campaigns" description="Emails you send to your subscribers." actions={newButton} />
      <ListToolbar placeholder="Search campaigns" tabs={tabs} />
      <DataList
        rows={rows}
        rowKey={(row) => row.id}
        href={(row) => `/admin/mailroom/campaigns/${row.id}`}
        columns={[
          { header: "Campaign", primary: true, cell: (row) => row.title },
          {
            header: "Status",
            phone: tab === "drafts" ? undefined : "badge",
            cell: (row) => <MailStatus status={row.status} />,
          },
          { header: "Audience", phone: "meta", cell: (row) => row.audience },
          {
            header: tab === "scheduled" ? "Sends" : tab === "sent" ? "Started" : "Edited",
            phone: "meta",
            cell: (row) => formatDateTime(row.date),
          },
          ...(tab === "sent"
            ? [
                { header: "Sent to", align: "right" as const, cell: (row: (typeof rows)[number]) => row.sent },
                { header: "Opened", align: "right" as const, cell: (row: (typeof rows)[number]) => row.openRate },
                { header: "Clicked", align: "right" as const, cell: (row: (typeof rows)[number]) => row.clickRate },
              ]
            : []),
        ]}
        empty={
          search ? (
            <EmptyList icon="mail" title="No campaigns match" text="Try a different word, or look in another tab." />
          ) : tab === "drafts" ? (
            <EmptyList icon="mail" title="No drafts" text="Write an email about new plants or a restock.">
              {newButton}
            </EmptyList>
          ) : tab === "scheduled" ? (
            <EmptyList
              icon="mail"
              title="Nothing scheduled"
              text="Open a draft and choose Schedule to send it later."
            />
          ) : (
            <EmptyList
              icon="mail"
              title="Nothing sent yet"
              text="Results show up here after you send your first campaign."
            />
          )
        }
      />
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
