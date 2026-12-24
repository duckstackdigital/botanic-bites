import { Users } from "lucide-react";
import { redirect } from "react-router";
import { DataList } from "~/components/admin/data-list";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { customerName, personFilter, searchWords } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney, pluralise } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/customers";

const PAGE_SIZE = 25;
const TABS = [
  { value: "all", label: "All" },
  { value: "ordered", label: "Has ordered" },
];

export function meta() {
  return [{ title: "Customers | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page"))) || 1);
  const search = url.searchParams.get("q")?.trim() ?? "";
  const ordered = url.searchParams.get("status") === "ordered";

  // The inner join keeps only customers who have at least one paid order.
  const columns = "id, first_name, last_name, email, created_at";
  let query = db
    .from("customers")
    .select(ordered ? `${columns}, orders!inner(id)` : columns, { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (ordered) query = query.not("orders.paid_at", "is", null);
  for (const word of searchWords(search)) query = query.or(personFilter(word));

  const { data, count, error } = await query;
  if (error?.code === "PGRST103") throw redirect("/admin/customers");
  if (error) throw new Error(error.message);
  const rows = data as unknown as {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    created_at: string;
  }[];

  const paid = rows.length
    ? must(
        await db
          .from("orders")
          .select("customer_id, total_cents, refunded_cents")
          .in(
            "customer_id",
            rows.map((row) => row.id),
          )
          .not("paid_at", "is", null),
      )
    : [];
  const customers = rows.map((row) => {
    const own = paid.filter((order) => order.customer_id === row.id);
    return {
      ...row,
      orders: own.length,
      spent: own.reduce((sum, order) => sum + order.total_cents - order.refunded_cents, 0),
    };
  });

  return { customers, total: count ?? 0, page, search };
}

export default function Customers({ loaderData }: Route.ComponentProps) {
  const { customers, total, page, search } = loaderData;
  return (
    <>
      <PageHeader title="Customers" />
      <ListToolbar placeholder="Search name or email" tabs={TABS} />
      <DataList
        rows={customers}
        rowKey={(customer) => customer.id}
        href={(customer) => `/admin/customers/${customer.id}`}
        columns={[
          { header: "Name", primary: true, cell: (c) => customerName(c) },
          { header: "Email", phone: "meta", cell: (c) => c.email },
          { header: "Added", cell: (c) => formatDate(c.created_at) },
          {
            header: "Orders",
            phone: "meta",
            align: "right",
            cell: (c) => (
              <>
                <span className="md:hidden">{pluralise(c.orders, "order")}</span>
                <span className="max-md:hidden">{c.orders}</span>
              </>
            ),
          },
          { header: "Spent", phone: "end", align: "right", cell: (c) => formatMoney(c.spent) },
        ]}
        empty={
          <EmptyList
            icon={Users}
            title="No customers here"
            text={
              search
                ? "Try part of their email address."
                : "Customers appear after they check out or create an account."
            }
          />
        }
      />
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
