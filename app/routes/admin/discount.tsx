import { useEffect } from "react";
import { data, redirect, useFetcher, useSearchParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { DiscountEditor } from "~/components/admin/discount-editor";
import type { DiscountDraft } from "~/components/admin/discount-rules";
import { sessionContext } from "~/lib/context.server";
import { centsToInput, fromLocalInput, parseMoney, toLocalInput } from "~/lib/format";
import { readJson, validationErrors } from "~/lib/products.server";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/discount";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.draft.title || "Add discount"} | Admin` }];
}

const notFound = () => new Response("Discount not found", { status: 404 });

export async function loader({ params, context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const isNew = params.id === "new";
  if (!isNew && !z.uuid().safeParse(params.id).success) throw notFound();

  const [collections, products] = await Promise.all([
    db.from("collections").select("id, title").order("title"),
    db.from("products").select("id, title, product_images(path, position)").neq("status", "archived").order("title"),
  ]);
  const lookups = {
    collections: must(collections),
    products: must(products).map((product) => ({
      id: product.id,
      title: product.title,
      image: [...product.product_images].sort((a, b) => a.position - b.position)[0]?.path ?? null,
    })),
  };
  const blank: DiscountDraft = {
    automatic: false,
    code: "",
    title: "",
    kind: "percentage",
    value: "10",
    appliesTo: "all",
    collectionIds: [],
    productIds: [],
    excludesSale: false,
    minSubtotal: "",
    minQuantity: "",
    usageLimit: "",
    perCustomerLimit: "",
    firstOrderOnly: false,
    startsAt: toLocalInput(new Date().toISOString()),
    endsAt: "",
    isActive: true,
  };
  if (isNew) return { ...lookups, id: null, version: "new", uses: 0, draft: blank };

  const found = await db.from("discounts").select("*, discount_redemptions(count)").eq("id", params.id).maybeSingle();
  if (found.error) throw new Error(found.error.message);
  const discount = found.data;
  if (!discount) throw notFound();
  const optional = (value: number | null) => (value ? String(value) : "");
  const draft: DiscountDraft = {
    automatic: discount.code === null,
    code: discount.code === null ? "" : String(discount.code),
    title: discount.title,
    kind: discount.kind as DiscountDraft["kind"],
    value:
      discount.kind === "fixed"
        ? centsToInput(discount.value)
        : discount.kind === "percentage"
          ? String(discount.value)
          : "",
    appliesTo: discount.applies_to as DiscountDraft["appliesTo"],
    collectionIds: discount.collection_ids,
    productIds: discount.product_ids,
    excludesSale: discount.excludes_sale_items,
    minSubtotal: discount.min_subtotal_cents ? centsToInput(discount.min_subtotal_cents) : "",
    minQuantity: optional(discount.min_quantity),
    usageLimit: optional(discount.usage_limit),
    perCustomerLimit: optional(discount.per_customer_limit),
    firstOrderOnly: discount.first_order_only,
    startsAt: toLocalInput(discount.starts_at),
    endsAt: toLocalInput(discount.ends_at),
    isActive: discount.is_active,
  };
  return {
    ...lookups,
    id: discount.id,
    version: discount.updated_at,
    uses: discount.discount_redemptions[0]?.count ?? 0,
    draft,
  };
}

const count = z
  .string()
  .trim()
  .regex(/^\d{0,6}$/, "Use a whole number");
const localDate = z.union([
  z.literal(""),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Choose a date and time"),
]);

const schema = z
  .object({
    automatic: z.boolean(),
    code: z.string().trim(),
    title: z.string().trim().min(1, "Give the discount a title").max(120),
    kind: z.enum(["percentage", "fixed", "free_shipping"]),
    value: z.string().trim(),
    appliesTo: z.enum(["all", "collections", "products"]),
    collectionIds: z.array(z.uuid()),
    productIds: z.array(z.uuid()),
    excludesSale: z.boolean(),
    minSubtotal: z.string().trim(),
    minQuantity: count,
    usageLimit: count,
    perCustomerLimit: count,
    firstOrderOnly: z.boolean(),
    startsAt: localDate,
    endsAt: localDate,
    isActive: z.boolean(),
  })
  .superRefine((input, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!input.automatic && !/^[A-Za-z0-9_-]{2,40}$/.test(input.code)) {
      issue("code", "Use 2 to 40 letters, numbers, dashes or underscores, without spaces");
    }
    if (input.kind === "percentage" && !/^([1-9]\d?|100)$/.test(input.value)) {
      issue("value", "Enter a percentage from 1 to 100");
    }
    if (input.kind === "fixed" && !parseMoney(input.value)) issue("value", "Enter an amount, such as 50");
    if (input.minSubtotal && parseMoney(input.minSubtotal) === null) {
      issue("minSubtotal", "Enter an amount, such as 500");
    }
    if (input.appliesTo === "collections" && !input.collectionIds.length) {
      issue("appliesTo", "Choose at least one collection");
    }
    if (input.appliesTo === "products" && !input.productIds.length) issue("appliesTo", "Choose at least one product");
    if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) {
      issue("endsAt", "The end must be after the start");
    }
  });

type ActionResult = { message?: string; errors?: Record<string, string> };
const reply = (result: ActionResult, status = 200) => data(result, { status });

/** Copies a discount, switched off so it can be checked before it goes live. */
async function duplicate(db: Db, id: string) {
  const {
    id: _id,
    created_at,
    updated_at,
    ...source
  } = must(await db.from("discounts").select("*").eq("id", id).single());
  const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
  const code = source.code === null ? null : `${String(source.code).slice(0, 35)}-${suffix}`;
  const copy = must(
    await db
      .from("discounts")
      .insert({ ...source, code, title: `Copy of ${source.title}`, is_active: false })
      .select("id")
      .single(),
  );
  return copy.id;
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const form = await request.formData();
  const intent = form.get("intent");
  const id = params.id === "new" ? null : params.id;

  if (intent === "delete" && id) {
    must(await db.from("discounts").delete().eq("id", id).select("id"));
    return redirect("/admin/discounts?deleted=1");
  }
  if (intent === "duplicate" && id) return redirect(`/admin/discounts/${await duplicate(db, id)}?added=1`);

  const parsed = schema.safeParse(readJson(form.get("discount")));
  if (!parsed.success) return reply({ errors: validationErrors(parsed.error) }, 400);
  const input = parsed.data;
  const row = {
    title: input.title,
    code: input.automatic ? null : input.code.toUpperCase(),
    kind: input.kind,
    value:
      input.kind === "percentage" ? Number(input.value) : input.kind === "fixed" ? (parseMoney(input.value) ?? 0) : 0,
    applies_to: input.appliesTo,
    collection_ids: input.appliesTo === "collections" ? input.collectionIds : [],
    product_ids: input.appliesTo === "products" ? input.productIds : [],
    excludes_sale_items: input.excludesSale,
    min_subtotal_cents: parseMoney(input.minSubtotal) ?? 0,
    min_quantity: Number(input.minQuantity),
    usage_limit: Number(input.usageLimit) || null,
    per_customer_limit: Number(input.perCustomerLimit) || null,
    first_order_only: input.firstOrderOnly,
    starts_at: fromLocalInput(input.startsAt) ?? new Date().toISOString(),
    ends_at: fromLocalInput(input.endsAt),
    is_active: input.isActive,
  };
  const written = id
    ? await db.from("discounts").update(row).eq("id", id).select("id").single()
    : await db.from("discounts").insert(row).select("id").single();
  if (written.error?.code === "23505")
    return reply({ errors: { code: "Another discount already uses this code" } }, 400);
  const discountId = must(written).id;
  return id ? reply({ message: "Discount saved" }) : redirect(`/admin/discounts/${discountId}?added=1`);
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
    toast.success("Discount added", { id: "discount-added" });
    setParams({}, { replace: true, preventScrollReset: true });
  }, [added, setParams]);

  return <DiscountEditor key={`${loaderData.id}:${loaderData.version}`} {...loaderData} fetcher={fetcher} />;
}
