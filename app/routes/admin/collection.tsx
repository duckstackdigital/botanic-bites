import { useEffect } from "react";
import { data, redirect, useFetcher, useSearchParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { type CollectionDraft, CollectionEditor } from "~/components/admin/product-collection-editor";
import { sessionContext } from "~/lib/context.server";
import { slugify } from "~/lib/format";
import { readJson, validationErrors } from "~/lib/products.server";
import { cleanHtml } from "~/lib/sanitize";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/collection";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.draft.title || "Add collection"} | Admin` }];
}

const notFound = () => new Response("Collection not found", { status: 404 });

export async function loader({ params, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const isNew = params.id === "new";
  if (!isNew && !z.uuid().safeParse(params.id).success) throw notFound();

  const products = must(
    await db.from("products").select("id, title, status, product_images(path, position)").order("title"),
  ).map((product) => ({
    id: product.id,
    title: product.title,
    note: product.status === "active" ? undefined : product.status,
    image: [...product.product_images].sort((a, b) => a.position - b.position)[0]?.path ?? null,
  }));
  const blank: CollectionDraft = {
    title: "",
    handle: "",
    descriptionHtml: "",
    imagePath: "",
    isPublished: true,
    position: "0",
    seoTitle: "",
    seoDescription: "",
    productIds: [],
  };
  if (isNew) return { id: null, version: "new", products, liveHandle: null, draft: blank };

  const found = await db
    .from("collections")
    .select("*, collection_products(product_id, position)")
    .eq("id", params.id)
    .order("position", { referencedTable: "collection_products" })
    .maybeSingle();
  if (found.error) throw new Error(found.error.message);
  const collection = found.data;
  if (!collection) throw notFound();

  const draft: CollectionDraft = {
    title: collection.title,
    handle: collection.handle,
    descriptionHtml: collection.description_html,
    imagePath: collection.image_path ?? "",
    isPublished: collection.is_published,
    position: String(collection.position),
    seoTitle: collection.seo_title ?? "",
    seoDescription: collection.seo_description ?? "",
    productIds: collection.collection_products.map((row) => row.product_id),
  };
  return {
    id: collection.id,
    version: collection.updated_at,
    products,
    liveHandle: collection.is_published ? collection.handle : null,
    draft,
  };
}

const schema = z.object({
  title: z.string().trim().min(1, "Give the collection a name").max(200),
  handle: z.string().trim().max(200),
  descriptionHtml: z.string().max(100_000),
  imagePath: z.string(),
  isPublished: z.boolean(),
  position: z.string().regex(/^\d{0,4}$/, "Use a whole number"),
  seoTitle: z.string().trim().max(200),
  seoDescription: z.string().trim().max(400),
  productIds: z.array(z.uuid()),
});

type ActionResult = { message?: string; errors?: Record<string, string> };
const reply = (result: ActionResult, status = 200) => data(result, { status });

export async function action({ request, params, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const form = await request.formData();
  const id = params.id === "new" ? null : params.id;

  if (form.get("intent") === "delete" && id) {
    must(await db.from("collections").delete().eq("id", id).select("id"));
    return redirect("/admin/collections?deleted=1");
  }

  const parsed = schema.safeParse(readJson(form.get("collection")));
  if (!parsed.success) return reply({ errors: validationErrors(parsed.error) }, 400);
  const input = parsed.data;
  const handle = slugify(input.handle || input.title);
  if (!handle) return reply({ errors: { handle: "Use letters or numbers in the URL handle" } }, 400);

  const row = {
    title: input.title,
    handle,
    description_html: cleanHtml(input.descriptionHtml),
    image_path: input.imagePath || null,
    is_published: input.isPublished,
    position: Number(input.position) || 0,
    seo_title: input.seoTitle || null,
    seo_description: input.seoDescription || null,
  };
  const written = id
    ? await db.from("collections").update(row).eq("id", id).select("id").single()
    : await db.from("collections").insert(row).select("id").single();
  if (written.error?.code === "23505") {
    return reply({ errors: { handle: "Another collection already uses this handle" } }, 400);
  }
  const collectionId = must(written).id;

  if (input.productIds.length) {
    const members = input.productIds.map((product_id, position) => ({
      collection_id: collectionId,
      product_id,
      position,
    }));
    must(await db.from("collection_products").upsert(members).select("product_id"));
  }
  let removal = db.from("collection_products").delete().eq("collection_id", collectionId);
  if (input.productIds.length) removal = removal.not("product_id", "in", `(${input.productIds.join(",")})`);
  must(await removal.select("product_id"));

  return id ? reply({ message: "Collection saved" }) : redirect(`/admin/collections/${collectionId}?added=1`);
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const [params, setParams] = useSearchParams();
  const added = params.has("added");
  const message = fetcher.data?.message;

  useEffect(() => {
    if (fetcher.data && message) toast.success(message);
  }, [fetcher.data, message]);
  useEffect(() => {
    if (!added) return;
    toast.success("Collection added", { id: "collection-added" });
    setParams({}, { replace: true, preventScrollReset: true });
  }, [added, setParams]);

  return <CollectionEditor key={`${loaderData.id}:${loaderData.version}`} {...loaderData} fetcher={fetcher} />;
}
