import { PackageOpen } from "lucide-react";
import { redirect } from "react-router";
import { DataList } from "~/components/admin/data-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { customerName, getOrderPrefix, personFilter, searchWords } from "~/components/admin/order-format";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { orderFulfilmentBadge, orderPaymentBadge, StatusBadge } from "~/components/admin/status-badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney, pluralise } from "~/lib/format";
import type { Route } from "./+types/orders";

const PAGE_SIZE = 25;
const PAID = ["paid", "partially_refunded"];
const TABS = [
  { value: "to_pack", label: "To pack", empty: "Nothing to pack. New paid orders will show up here." },
  { value: "awaiting", label: "Awaiting payment", empty: "No orders are waiting for payment." },
  { value: "sent", label: "Ready or shipped", empty: "Orders you mark as shipped or ready will wait here." },
  { value: "done", label: "Done", empty: "Delivered and collected orders will be listed here." },
  { value: "cancelled", label: "Cancelled", empty: "No cancelled orders." },
  { value: "all", label: "All", empty: "No orders yet. Share your shop link to get the first one." },
];

export function meta() {
  return [{ title: "Orders | Admin" }];
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const tab = TABS.find((t) => t.value === url.searchParams.get("status")) ?? TABS[0];
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page"))) || 1);
  const search = url.searchParams.get("q")?.trim() ?? "";
  const prefix = await getOrderPrefix(db);

  let query = db
    .from("orders")
    .select(
      "id, number, first_name, last_name, email, created_at, total_cents, payment_status, fulfilment_status, cancelled_at, shipping_kind, needs_attention, order_items(quantity)",
      { count: "exact" },
    );

  if (tab.value === "to_pack")
    query = query.in("payment_status", PAID).eq("fulfilment_status", "unfulfilled").is("cancelled_at", null);
  if (tab.value === "awaiting") query = query.eq("payment_status", "pending").is("cancelled_at", null);
  if (tab.value === "sent")
    query = query.in("fulfilment_status", ["ready_for_pickup", "shipped"]).is("cancelled_at", null);
  if (tab.value === "done") query = query.eq("fulfilment_status", "delivered").is("cancelled_at", null);
  if (tab.value === "cancelled") query = query.not("cancelled_at", "is", null);

  // "1004", "#1004" and "BB1004" all mean order 1004.
  const bare = search.toLowerCase().startsWith(prefix.toLowerCase()) ? search.slice(prefix.length) : search;
  const number = /^#?(\d{1,9})$/.exec(bare.trim())?.[1];
  if (number) query = query.eq("number", Number(number));
  else for (const word of searchWords(search)) query = query.or(personFilter(word));

  const { data, count, error } = await query
    .order("created_at", { ascending: tab.value === "to_pack" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // A page past the end happens after orders move to another tab.
  if (error?.code === "PGRST103") {
    url.searchParams.delete("page");
    throw redirect(`/admin/orders?${url.searchParams}`);
  }
  if (error) throw new Error(error.message);

  return { orders: data, total: count ?? 0, page, prefix, tab: tab.value, search };
}

export default function Orders({ loaderData }: Route.ComponentProps) {
  const { orders, total, page, prefix, tab, search } = loaderData;
  const emptyText = search
    ? "No orders match that search in this tab. Try the All tab."
    : TABS.find((t) => t.value === tab)?.empty;

  return (
    <>
      <PageHeader title="Orders" />
      <ListToolbar placeholder="Search number, email or name" tabs={TABS} />
      <DataList
        rows={orders}
        rowKey={(order) => order.id}
        href={(order) => `/admin/orders/${order.id}`}
        columns={[
          {
            header: "Order",
            primary: true,
            cell: (order) => (
              <>
                {prefix}
                {order.number} {customerName(order)}
              </>
            ),
          },
          { header: "Date", cell: (order) => formatDate(order.created_at) },
          {
            header: "Items",
            cell: (order) =>
              pluralise(
                order.order_items.reduce((sum, item) => sum + item.quantity, 0),
                "item",
              ),
          },
          {
            header: "Status",
            cell: (order) => (
              <span className="flex flex-wrap gap-1">
                {order.cancelled_at ? (
                  <StatusBadge tone="danger">Cancelled</StatusBadge>
                ) : (
                  <>
                    {orderPaymentBadge(order.payment_status)}
                    {orderFulfilmentBadge(order.fulfilment_status)}
                  </>
                )}
                {order.needs_attention && <StatusBadge tone="danger">Needs attention</StatusBadge>}
              </span>
            ),
          },
          { header: "Shipping", cell: (order) => (order.shipping_kind === "pickup" ? "Pickup" : "Delivery") },
          { header: "Total", align: "right", cell: (order) => formatMoney(order.total_cents) },
        ]}
        empty={
          <Empty className="border">
            <EmptyHeader>
              <PackageOpen className="text-muted-foreground size-8" strokeWidth={1.25} aria-hidden />
              <EmptyTitle>No orders here</EmptyTitle>
              <EmptyDescription>{emptyText}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      />
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
