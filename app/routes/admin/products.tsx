import { Plus, Sprout } from "lucide-react";
import { useEffect, useState } from "react";
import { data, Link, useFetcher, useSearchParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { EmptyList } from "~/components/admin/empty-list";
import { ListToolbar } from "~/components/admin/list-toolbar";
import { PageHeader } from "~/components/admin/page-header";
import { Pager } from "~/components/admin/pager";
import { type BulkStatus, ProductList, type ProductRow } from "~/components/admin/product-list";
import { Button } from "~/components/ui/button";
import { sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/products";

const PAGE_SIZE = 25;
const TABS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "unlisted", label: "Unlisted" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
  { value: "sold-out", label: "Sold out" },
] as const;

export function meta() {
  return [{ title: "Products | Admin" }];
}

const matches = (row: ProductRow, tab: string) =>
  tab === "all" || (tab === "sold-out" ? row.soldOut : row.status === tab);

export async function loader({ url, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  // A nursery's catalogue is small, so counting and filtering here keeps the tabs exact.
  const products = must(
    await db
      .from("products")
      .select(
        "id, title, status, product_type, product_variants(sku, price_cents, stock_on_hand, stock_reserved, track_inventory, allow_backorder), product_images(path, position)",
      )
      .order("updated_at", { ascending: false }),
  );
  const rows = products.map((product): ProductRow & { haystack: string } => {
    const variants = product.product_variants;
    const counted = variants.filter((variant) => variant.track_inventory);
    const prices = variants.map((variant) => variant.price_cents);
    return {
      id: product.id,
      title: product.title,
      status: product.status,
      image: [...product.product_images].sort((a, b) => a.position - b.position)[0]?.path ?? null,
      stock: counted.length ? counted.reduce((sum, variant) => sum + variant.stock_on_hand, 0) : null,
      variantCount: variants.length,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      soldOut:
        product.status !== "archived" &&
        counted.length === variants.length &&
        counted.every((v) => !v.allow_backorder && v.stock_on_hand - v.stock_reserved <= 0),
      haystack: [product.title, product.product_type, ...variants.map((v) => v.sku ?? "")].join(" ").toLowerCase(),
    };
  });

  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const tab = url.searchParams.get("status") ?? "all";
  const found = query ? rows.filter((row) => row.haystack.includes(query)) : rows;
  const shown = found.filter((row) => matches(row, tab));
  const page = Math.min(
    Math.max(1, Number(url.searchParams.get("page")) || 1),
    Math.max(1, Math.ceil(shown.length / PAGE_SIZE)),
  );
  return {
    rows: shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ haystack, ...row }) => row),
    tabs: TABS.map((t) => ({ ...t, count: found.filter((row) => matches(row, t.value)).length })),
    total: shown.length,
    page,
    filtered: Boolean(query) || tab !== "all",
  };
}

const bulkSchema = z.object({
  intent: z.enum(["active", "unlisted", "draft", "archived"]),
  ids: z.array(z.uuid()).min(1),
});

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const form = await request.formData();
  const parsed = bulkSchema.safeParse({ intent: form.get("intent"), ids: form.getAll("ids") });
  if (!parsed.success) return data({ message: undefined, error: "Select at least one product." }, { status: 400 });
  const { intent, ids } = parsed.data;
  const changed = must(await db.from("products").update({ status: intent }).in("id", ids).select("id")).length;
  const verb = { active: "published", unlisted: "unlisted", draft: "moved to draft", archived: "archived" }[intent];
  return data({ message: `${pluralise(changed, "product")} ${verb}`, error: undefined });
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const { rows, tabs, total, page, filtered } = loaderData;
  const fetcher = useFetcher<typeof action>();
  const [selected, setSelected] = useState<string[]>([]);
  const [params, setParams] = useSearchParams();
  const deleted = params.has("deleted");

  useActionToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.message) setSelected([]);
  }, [fetcher.data]);
  useEffect(() => {
    if (!deleted) return;
    toast.success("Product deleted", { id: "product-deleted" });
    setParams({}, { replace: true });
  }, [deleted, setParams]);

  const changeStatus = (status: BulkStatus, ids: string[]) => {
    // FormData, because a plain object would join the ids into one value.
    const form = new FormData();
    form.set("intent", status);
    for (const id of ids) form.append("ids", id);
    fetcher.submit(form, { method: "post" });
  };

  const addButton = (
    <Button asChild>
      <Link to="/admin/products/new">
        <Plus aria-hidden />
        Add product
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Products" actions={addButton} />
      <ListToolbar placeholder="Search products or SKUs" tabs={tabs} />
      {rows.length === 0 ? (
        <EmptyList
          icon={Sprout}
          title={filtered ? "No products match" : "No products yet"}
          text={
            filtered ? "Try another search or tab." : "Add your first plant. A photo, name, price and stock are enough."
          }
        >
          {!filtered && addButton}
        </EmptyList>
      ) : (
        <ProductList
          rows={rows}
          selected={selected}
          onSelect={setSelected}
          busy={fetcher.state !== "idle"}
          onBulk={changeStatus}
        />
      )}
      <Pager page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
