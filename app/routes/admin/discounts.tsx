import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { DataList } from "~/components/admin/data-list";
import { discountState } from "~/components/admin/discount-rules";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { PageHeader } from "~/components/admin/page-header";
import { StatusBadge } from "~/components/admin/status-badge";
import { Plus } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/discounts";

const TABS = [
  { value: "active", label: "Active" },
  { value: "scheduled", label: "Scheduled" },
  { value: "expired", label: "Expired" },
  { value: "off", label: "Off" },
  { value: "all", label: "All" },
];
const BADGES = {
  active: ["success", "Active"],
  scheduled: ["info", "Scheduled"],
  expired: ["neutral", "Expired"],
  off: ["warning", "Switched off"],
} as const;

export function meta() {
  return [{ title: "Discounts | Admin" }];
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const found = must(
    await db.from("discounts").select("*, discount_redemptions(count)").order("created_at", { ascending: false }),
  );
  const rows = found.map((discount) => {
    const uses = discount.discount_redemptions[0]?.count ?? 0;
    return {
      id: discount.id,
      title: discount.title,
      code: discount.code === null ? null : String(discount.code),
      kind: discount.kind,
      value: discount.value,
      startsAt: discount.starts_at,
      endsAt: discount.ends_at,
      usageLimit: discount.usage_limit,
      uses,
      state: discountState(discount, uses),
    };
  });
  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const tab = url.searchParams.get("status") ?? "active";
  const matching = query ? rows.filter((r) => `${r.title} ${r.code ?? ""}`.toLowerCase().includes(query)) : rows;
  const inTab = (value: string) => matching.filter((row) => value === "all" || row.state === value);
  return {
    rows: inTab(tab),
    tabs: TABS.map((t) => ({ ...t, count: inTab(t.value).length })),
    hasAny: rows.length > 0,
  };
}

const Ends = ({ at }: { at: string }) => (
  <>
    <span className="md:hidden">Ends </span>
    {formatDate(at)}
  </>
);

export default function Page({ loaderData }: Route.ComponentProps) {
  const [params, setParams] = useSearchParams();
  const deleted = params.has("deleted");
  useEffect(() => {
    if (!deleted) return;
    toast.success("Discount deleted", { id: "discount-deleted" });
    setParams({}, { replace: true });
  }, [deleted, setParams]);

  const addButton = (
    <Button asChild>
      <Link to="/admin/discounts/new">
        <Plus aria-hidden />
        Add discount
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Discounts" actions={addButton} />
      <ListToolbar placeholder="Search by code or title" tabs={loaderData.tabs} />
      <DataList
        rows={loaderData.rows}
        rowKey={(row) => row.id}
        href={(row) => `/admin/discounts/${row.id}`}
        columns={[
          {
            header: "Discount",
            primary: true,
            cell: (row) => (
              <span>
                <span className="block font-medium">{row.code ?? row.title}</span>
                <span className="text-muted-foreground block text-sm font-normal">
                  {row.code ? row.title : "Automatic"}
                </span>
              </span>
            ),
          },
          {
            header: "Value",
            phone: "end",
            cell: (row) =>
              row.kind === "percentage"
                ? `${row.value}% off`
                : row.kind === "fixed"
                  ? `${formatMoney(row.value)} off`
                  : "Free delivery",
          },
          {
            header: "Status",
            phone: "badge",
            cell: (row) => (
              <span className={row.state === "active" ? "max-md:hidden" : undefined}>
                <StatusBadge tone={BADGES[row.state][0]}>{BADGES[row.state][1]}</StatusBadge>
              </span>
            ),
          },
          {
            header: "Used",
            phone: "meta",
            cell: (row) => (
              <>
                <span className="md:hidden">Used </span>
                {row.usageLimit ? `${row.uses} of ${row.usageLimit}` : row.uses}
              </>
            ),
          },
          {
            header: "Ends",
            phone: "meta",
            align: "right",
            cell: (row) => (row.endsAt ? <Ends at={row.endsAt} /> : null),
          },
        ]}
        empty={
          <EmptyList
            icon="tag"
            title={loaderData.hasAny ? "Nothing in this list" : "No discounts yet"}
            text={
              loaderData.hasAny
                ? "Try another tab or search."
                : "Add a code to share, or a discount that applies by itself at checkout."
            }
          >
            {addButton}
          </EmptyList>
        }
      />
    </>
  );
}
