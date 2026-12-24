import { data, redirect, useFetcher } from "react-router";
import { z } from "zod";
import { useActionToast } from "~/components/admin/action-toast";
import { useAddedNotice } from "~/components/admin/editor-notices";
import { ProductEditor } from "~/components/admin/product-editor";
import { isPublished } from "~/components/admin/product-status";
import { sessionContext } from "~/lib/context.server";
import { centsToInput } from "~/lib/format";
import { deleteProduct, duplicateProduct, type ProductDraft, readJson, saveProduct } from "~/lib/products.server";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/product";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.draft.title || "Add product"} | Admin` }];
}

const blank: ProductDraft = {
  title: "",
  descriptionHtml: "",
  status: "draft",
  productType: "",
  tags: [],
  collectionIds: [],
  isFeatured: false,
  careGuide: "",
  seoTitle: "",
  seoDescription: "",
  handle: "",
  optionNames: [],
  variants: [
    {
      optionValues: [],
      price: "",
      compareAt: "",
      sku: "",
      stock: "",
      initialStock: "",
      weight: "",
      trackInventory: true,
      allowBackorder: false,
    },
  ],
  images: [],
};

const notFound = () => new Response("Product not found", { status: 404 });

export async function loader({ params, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const isNew = params.id === "new";
  if (!isNew && !z.uuid().safeParse(params.id).success) throw notFound();

  const [collections, types, guides] = await Promise.all([
    db.from("collections").select("id, title").order("position").order("title"),
    db.from("products").select("product_type").neq("product_type", ""),
    db.from("pages").select("handle, title").eq("kind", "guide").order("title"),
  ]);
  const lookups = {
    collections: must(collections),
    productTypes: [...new Set(must(types).map((row) => row.product_type))].sort(),
    guides: must(guides),
  };
  if (isNew) return { ...lookups, id: null, version: "new", orderCount: 0, liveHandle: null, draft: blank };

  const [found, orders] = await Promise.all([
    db
      .from("products")
      .select("*, product_variants(*), product_images(*), collection_products(collection_id)")
      .eq("id", params.id)
      .order("position", { referencedTable: "product_variants" })
      .order("position", { referencedTable: "product_images" })
      .maybeSingle(),
    db.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", params.id),
  ]);
  if (found.error) throw new Error(found.error.message);
  const product = found.data;
  if (!product) throw notFound();

  const draft: ProductDraft = {
    title: product.title,
    descriptionHtml: product.description_html,
    status: product.status as ProductDraft["status"],
    productType: product.product_type,
    tags: product.tags,
    collectionIds: product.collection_products.map((row) => row.collection_id),
    isFeatured: product.is_featured,
    careGuide: product.care_guide_handle ?? "",
    seoTitle: product.seo_title ?? "",
    seoDescription: product.seo_description ?? "",
    handle: product.handle,
    optionNames: product.option_names,
    variants: product.product_variants.map((variant) => ({
      id: variant.id,
      optionValues: variant.option_values,
      price: centsToInput(variant.price_cents),
      compareAt: centsToInput(variant.compare_at_price_cents),
      sku: variant.sku ?? "",
      stock: String(variant.stock_on_hand),
      initialStock: String(variant.stock_on_hand),
      weight: variant.weight_grams ? String(variant.weight_grams) : "",
      trackInventory: variant.track_inventory,
      allowBackorder: variant.allow_backorder,
    })),
    images: product.product_images.map(({ id, path, alt, width, height }) => ({ id, path, alt, width, height })),
  };
  return {
    ...lookups,
    id: product.id,
    version: product.updated_at,
    orderCount: orders.count ?? 0,
    liveHandle: isPublished(product.status) ? product.handle : null,
    draft,
  };
}

type ActionResult = { message?: string; errors?: Record<string, string> };
const reply = (result: ActionResult, status = 200) => data(result, { status });

export async function action({ request, params, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const id = params.id === "new" ? null : params.id;

  if (intent === "save") {
    const before = id ? must(await db.from("products").select("status").eq("id", id).single()).status : null;
    const input = readJson(form.get("product"));
    const result = await saveProduct(db, id, input);
    if (!result.ok) return reply({ errors: result.errors }, 400);
    const { status } = input as ProductDraft;
    const published = isPublished(status) && !(before && isPublished(before));
    if (!id) return redirect(`/admin/products/${result.id}?added=${published ? "published" : "draft"}`);
    if (published) return reply({ message: "Product published" });
    return reply({ message: status === "draft" ? "Draft saved" : "Product saved" });
  }
  if (!id) return reply({ errors: { form: "Save the product first." } }, 400);
  if (intent === "duplicate") return redirect(`/admin/products/${await duplicateProduct(db, id)}?added=copy`);
  if (intent === "archive") {
    must(await db.from("products").update({ status: "archived" }).eq("id", id).select("id").single());
    return reply({ message: "Product archived" });
  }
  if (intent === "delete") {
    const refused = await deleteProduct(db, id);
    return refused ? reply({ errors: { form: refused } }, 400) : redirect("/admin/products?deleted=1");
  }
  return reply({ errors: { form: "Unknown action." } }, 400);
}

export default function Page({ loaderData }: Route.ComponentProps) {
  // Keyed by record, so a new product's page starts without the errors of the form that made it.
  const fetcher = useFetcher<typeof action>({ key: `product-${loaderData.id ?? "new"}` });
  useActionToast(fetcher.data);
  const added = useAddedNotice(loaderData.id, {
    published: "Product published",
    draft: "Draft saved",
    copy: "Product duplicated",
  });
  const saved = added || Boolean(fetcher.data?.message);

  // Remounting after each save starts the editor from what the database now holds.
  return (
    <ProductEditor key={`${loaderData.id}:${loaderData.version}`} {...loaderData} saved={saved} fetcher={fetcher} />
  );
}
