import { Link, useRouteLoaderData } from "react-router";
import { ChevronRight } from "~/components/icons";
import { SpotIcon } from "~/components/spot-icon";
import { PlantName } from "~/components/store/plant-name";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { getUser } from "~/lib/auth.server";
import { sessionContext } from "~/lib/context.server";
import { formatDate, formatMoney } from "~/lib/format";
import { orderStage } from "~/lib/orders";
import { must } from "~/lib/supabase.server";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/overview";

export async function loader({ context }: Route.LoaderArgs) {
  const user = getUser(context);
  // Filtered by user as well as by row level security, because staff can read every order.
  const orders = must(
    await context
      .get(sessionContext)
      .db.from("orders")
      .select(
        "id, number, created_at, total_cents, payment_status, fulfilment_status, shipping_kind, cancelled_at, order_items(id, title, image_path, quantity), customers!inner(user_id)",
      )
      .eq("customers.user_id", user.id)
      // Checkouts that were never paid are noise here.
      .or("payment_status.neq.pending,cancelled_at.is.null")
      .order("created_at", { ascending: false })
      .limit(100),
  );
  return { orders };
}

export default function AccountOrders({ loaderData }: Route.ComponentProps) {
  const prefix = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.settings.order_prefix ?? "#";
  if (loaderData.orders.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <SpotIcon name="receipt" />
          </EmptyMedia>
          <EmptyTitle>
            <h1>No orders yet</h1>
          </EmptyTitle>
          <EmptyDescription>Your orders and their tracking will show up here.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild size="lg">
            <Link to="/collections/shop-all">Shop all plants</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <>
      <h1 className="sr-only">Your orders</h1>
      <ul className="divide-y border-y">
        {loaderData.orders.map((order) => {
          const stage = orderStage(order);
          const [first, ...rest] = order.order_items;
          return (
            <li key={order.id}>
              <Link
                to={`/account/orders/${order.number}`}
                prefetch="intent"
                className="hover:bg-muted/60 flex items-center gap-4 py-4 sm:px-2"
              >
                <StoredImage path={first?.image_path} alt="" sizes="4rem" className="h-20 w-15 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{stage.title}</p>
                  <p className="truncate text-sm">
                    {first && <PlantName title={first.title} layout="inline" />}
                    {rest.length > 0 && ` and ${rest.length} more`}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-sm tabular-nums">
                    {prefix}
                    {order.number}, {formatDate(order.created_at)}, {formatMoney(order.total_cents)}
                  </p>
                </div>
                <ChevronRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
