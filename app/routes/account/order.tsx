import { Link, useRouteLoaderData } from "react-router";
import { ORDER_DETAIL_COLUMNS, OrderDetails } from "~/components/account/order-details";
import { ArrowLeft } from "~/components/icons";
import { OrderIcon } from "~/components/store/order-icon";
import { Button } from "~/components/ui/button";
import { getUser } from "~/lib/auth.server";
import { sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { orderStage } from "~/lib/orders";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/order";

export async function loader({ params, context }: Route.LoaderArgs) {
  const user = getUser(context);
  const number = Number(params.number);
  if (!Number.isInteger(number)) throw new Response("Not found", { status: 404 });
  const { data: order } = await context
    .get(sessionContext)
    .db.from("orders")
    .select(`${ORDER_DETAIL_COLUMNS}, customers!inner(user_id)`)
    .eq("number", number)
    .eq("customers.user_id", user.id)
    .maybeSingle();
  if (!order) throw new Response("Not found", { status: 404 });
  return { order };
}

export default function AccountOrder({ loaderData }: Route.ComponentProps) {
  const { order } = loaderData;
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  if (!layout) return null;
  const stage = orderStage(order);
  return (
    <>
      <Link to="/account" className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" aria-hidden /> All orders
      </Link>
      <p className="text-muted-foreground mt-2 text-sm">
        Order {layout.settings.order_prefix}
        {order.number}, placed {formatDate(order.created_at)}
      </p>
      <OrderIcon order={order} className="my-3 size-16" />
      <h1 className="mt-1 text-2xl font-medium">{stage.title}</h1>
      <p className="mt-1">{stage.body}</p>
      {order.payment_status === "pending" && !order.cancelled_at && (
        <Button asChild className="mt-4">
          <Link to={`/checkout/pay/${order.access_token}`}>Pay now</Link>
        </Button>
      )}
      <div className="mt-8 border-t pt-8">
        <OrderDetails order={order} settings={layout.settings} />
      </div>
    </>
  );
}
