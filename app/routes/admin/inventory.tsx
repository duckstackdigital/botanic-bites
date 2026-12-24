import { Boxes } from "lucide-react";
import { data, Link } from "react-router";
import { z } from "zod";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { StockHistory } from "~/components/admin/stock-history";
import { StockRow } from "~/components/admin/stock-row";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { parseForm } from "~/lib/forms.server";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/inventory";

const PAGE_SIZE = 30;

export function meta() {
  return [{ title: "Inventory | Admin" }];
}

/** The last movements of one variant, with names for the people and orders behind them. */
async function history(db: Db, variantId: string) {
  const movements = must(
    await db
      .from("inventory_movements")
      .select("id, delta, stock_after, reason, note, actor_id, order_id, created_at, orders(number)")
      .eq("variant_id", variantId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
  );
  const actorIds = [...new Set(movements.flatMap((row) => row.actor_id ?? []))];
  const people = actorIds.length
    ? must(await db.from("customers").select("user_id, first_name, last_name, email").in("user_id", actorIds))
    : [];
  const names = new Map(
    people.map((p) => [p.user_id, `${p.first_name} ${p.last_name}`.trim() || String(p.email)] as const),
  );
  return movements.map((row) => ({
    id: row.id,
    delta: row.delta,
    stockAfter: row.stock_after,
    reason: row.reason,
    note: row.note,
    at: row.created_at,
    orderId: row.order_id,
    orderNumber: row.orders?.number ?? null,
    who: row.actor_id ? (names.get(row.actor_id) ?? "Staff member") : "Automatic",
  }));
}

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const variantId = url.searchParams.get("history");
  if (variantId) {
    return { history: z.uuid().safeParse(variantId).success ? await history(db, variantId) : [], list: null };
  }

  const [variants, settings] = await Promise.all([
    db
      .from("product_variants")
      .select(
        "id, title, sku, position, stock_on_hand, stock_reserved, track_inventory, allow_backorder, products!inner(id, title, status, product_images(path, position))",
      )
      .neq("products.status", "archived"),
    db.from("store_settings").select("low_stock_threshold").single(),
  ]);
  const threshold = must(settings).low_stock_threshold;

  const rows = must(variants)
    .map((variant) => {
      const available = variant.stock_on_hand - variant.stock_reserved;
      const limited = variant.track_inventory && !variant.allow_backorder;
      return {
        id: variant.id,
        productId: variant.products.id,
        product: variant.products.title,
        variant: variant.title === "Default" ? "" : variant.title,
        sku: variant.sku ?? "",
        image: [...variant.products.product_images].sort((a, b) => a.position - b.position)[0]?.path ?? null,
        onHand: variant.stock_on_hand,
        reserved: variant.stock_reserved,
        available,
        tracked: variant.track_inventory,
        low: limited && available > 0 && available <= threshold,
        soldOut: limited && available <= 0,
        position: variant.position,
      };
    })
    .sort((a, b) => a.product.localeCompare(b.product) || a.position - b.position);

  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const tab = url.searchParams.get("status") ?? "all";
  const found = query
    ? rows.filter((row) => `${row.product} ${row.variant} ${row.sku}`.toLowerCase().includes(query))
    : rows;
  const low = found.filter((row) => row.low);
  const soldOut = found.filter((row) => row.soldOut);
  const shown = tab === "low" ? low : tab === "sold-out" ? soldOut : found;
  const page = Math.min(
    Math.max(1, Number(url.searchParams.get("page")) || 1),
    Math.max(1, Math.ceil(shown.length / PAGE_SIZE)),
  );

  return {
    history: null,
    list: {
      rows: shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      page,
      total: shown.length,
      filtered: Boolean(query) || tab !== "all",
      tabs: [
        { value: "all", label: "All", count: found.length },
        { value: "low", label: "Low", count: low.length },
        { value: "sold-out", label: "Sold out", count: soldOut.length },
      ],
    },
  };
}

const schema = z.object({
  variantId: z.uuid(),
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, "Enter a whole number from 0 to 9999"),
  reason: z.enum(["received", "correction", "damaged"]),
});

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return data({ ok: false, message: Object.values(parsed.errors)[0] }, { status: 400 });
  const { variantId, quantity, reason } = parsed.data;
  const { error } = await db.rpc("adjust_stock", {
    p_variant_id: variantId,
    p_mode: "set",
    p_quantity: Number(quantity),
    p_reason: reason,
  });
  if (error) return data({ ok: false, message: "Stock didn't save. Please try again." }, { status: 500 });
  return data({ ok: true, message: `Stock set to ${quantity}` });
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const { list } = loaderData;
  if (!list) return null;
  return (
    <>
      <PageHeader
        title="Inventory"
        description="Reserved stock is held by checkouts that haven't been paid yet. Available is what shoppers can still buy."
      />
      <ListToolbar placeholder="Search products or SKUs" tabs={list.tabs} />
      {list.rows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Boxes />
            </EmptyMedia>
            <EmptyTitle>{list.filtered ? "Nothing matches" : "No stock to count yet"}</EmptyTitle>
            <EmptyDescription>
              {list.filtered ? "Try another search or tab." : "Add a product and its stock will show here."}
            </EmptyDescription>
          </EmptyHeader>
          {!list.filtered && (
            <EmptyContent>
              <Button asChild>
                <Link to="/admin/products/new">Add product</Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <ul className="bg-card divide-y rounded-lg border">
          {list.rows.map((row) => (
            <StockRow key={row.id} row={row}>
              <StockHistory variantId={row.id} name={[row.product, row.variant].filter(Boolean).join(", ")} />
            </StockRow>
          ))}
        </ul>
      )}
      <Pager page={list.page} pageSize={PAGE_SIZE} total={list.total} />
    </>
  );
}
