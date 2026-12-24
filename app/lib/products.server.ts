import { z } from "zod";
import { MAX_SEO_DESCRIPTION, UNLIMITED_STOCK } from "./constants";
import { parseMoney, slugify } from "./format";
import type { FieldErrors } from "./forms.server";
import { cleanHtml } from "./sanitize";
import { type Db, must } from "./supabase.server";

const money = z.string().transform((text, ctx) => {
  const cents = parseMoney(text);
  if (cents === null) {
    ctx.addIssue({ code: "custom", message: "Enter a price, such as 120 or 129.50" });
    return z.NEVER;
  }
  return cents;
});
const optionalMoney = z.union([z.literal("").transform(() => null), money]);
const wholeNumber = z
  .string()
  .trim()
  .regex(/^-?\d{0,6}$/, "Use a whole number")
  .transform((text) => Number(text) || 0);

const variantSchema = z.object({
  id: z.uuid().optional(),
  optionValues: z.array(z.string().trim().min(1)).max(3),
  price: money,
  compareAt: optionalMoney,
  sku: z.string().trim().max(60),
  stock: wholeNumber,
  /** Stock as loaded into the editor, so an untouched field never overwrites later sales. */
  initialStock: z.string().transform((text) => (text === "" ? 0 : Number(text))),
  weight: wholeNumber.refine((grams) => grams >= 0, "Weight can't be negative"),
  trackInventory: z.boolean(),
  allowBackorder: z.boolean(),
});

const productSchema = z
  .object({
    title: z.string().trim().min(1, "Give the product a name").max(200),
    descriptionHtml: z.string().max(100_000),
    status: z.enum(["draft", "active", "unlisted", "archived"]),
    productType: z.string().trim().max(80),
    tags: z.array(z.string().trim().min(1).max(60)).max(50),
    collectionIds: z.array(z.uuid()),
    isFeatured: z.boolean(),
    careGuide: z.string(),
    seoTitle: z.string().trim().max(200),
    seoDescription: z.string().trim().max(MAX_SEO_DESCRIPTION),
    handle: z.string().trim().max(200),
    optionNames: z.array(z.string().trim().min(1, "Name each option, such as Size")).max(3),
    variants: z
      .array(variantSchema)
      .min(1, "Add at least one value to each option")
      .max(100, "That is over 100 variants"),
    images: z
      .array(
        z.object({
          id: z.uuid().optional(),
          path: z.string().min(1),
          alt: z.string().trim().max(300),
          width: z.number().int().nullable(),
          height: z.number().int().nullable(),
        }),
      )
      .max(30, "Use 30 photos at most"),
  })
  .superRefine((product, ctx) => {
    const seenSkus = new Set<string>();
    product.variants.forEach((variant, index) => {
      if (variant.optionValues.length !== product.optionNames.length) {
        ctx.addIssue({ code: "custom", path: ["variants"], message: "Every variant needs a value for each option" });
      }
      if (variant.sku && seenSkus.has(variant.sku)) {
        ctx.addIssue({ code: "custom", path: ["variants", index, "sku"], message: "This SKU is used twice" });
      }
      seenSkus.add(variant.sku);
    });
  });

export type ProductDraft = z.input<typeof productSchema>;
export type VariantDraft = ProductDraft["variants"][number];
export type ImageDraft = ProductDraft["images"][number];

type Result = { ok: true; id: string } | { ok: false; errors: FieldErrors };
const failed = (field: string, message: string): Result => ({ ok: false, errors: { [field]: message } });

export function validationErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[issue.path.join(".") || "form"] ??= issue.message;
  return errors;
}

/** Parses the JSON field the admin editors submit. */
export function readJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

/** First free handle: "venus-flytrap", then "venus-flytrap-2" and so on. */
export async function freeHandle(db: Db, table: "products" | "collections", base: string): Promise<string> {
  const stem = slugify(base) || "item";
  const taken = new Set(
    must(await db.from(table).select("handle").like("handle", `${stem}%`)).map((row) => row.handle),
  );
  let handle = stem;
  for (let n = 2; taken.has(handle); n++) handle = `${stem}-${n}`;
  return handle;
}

export async function saveProduct(db: Db, id: string | null, input: unknown): Promise<Result> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: validationErrors(parsed.error) };
  const product = parsed.data;

  const handle = slugify(product.handle || product.title);
  if (!handle) return failed("handle", "Use letters or numbers in the web address");

  const clash = must(await db.from("products").select("id").eq("handle", handle)).find((row) => row.id !== id);
  if (clash) return failed("handle", "Another product already uses this web address");

  const skus = product.variants.map((variant) => variant.sku).filter(Boolean);
  if (skus.length) {
    const used = must(await db.from("product_variants").select("sku, product_id").in("sku", skus));
    const other = used.find((row) => row.product_id !== id);
    if (other) {
      const index = product.variants.findIndex((variant) => variant.sku === other.sku);
      return failed(`variants.${index}.sku`, "Another product already uses this SKU");
    }
  }

  const existing = id
    ? must(await db.from("product_variants").select("id, title, stock_reserved").eq("product_id", id))
    : [];
  const existingIds = new Set(existing.map((variant) => variant.id));
  const keptIds = new Set(product.variants.map((variant) => variant.id));
  const removed = existing.filter((variant) => !keptIds.has(variant.id));
  const held = removed.find((variant) => variant.stock_reserved > 0);
  if (held) {
    return failed("variants", `"${held.title}" is in an unpaid checkout, so it can't be removed yet. Try again later.`);
  }

  const description = cleanHtml(product.descriptionHtml);
  const row = {
    handle,
    title: product.title,
    description_html: description === "<p></p>" ? "" : description,
    status: product.status,
    product_type: product.productType,
    tags: [...new Set(product.tags)],
    option_names: product.optionNames,
    is_featured: product.isFeatured,
    care_guide_handle: product.careGuide || null,
    seo_title: product.seoTitle || null,
    seo_description: product.seoDescription || null,
  };

  const written = id
    ? await db.from("products").update(row).eq("id", id).select("id").maybeSingle()
    : await db.from("products").insert(row).select("id").single();
  if (written.error?.code === "23505") return failed("handle", "Another product already uses this web address");
  if (!written.data) return failed("form", written.error?.message ?? "This product no longer exists");
  const productId = written.data.id;

  try {
    if (removed.length) {
      must(
        await db
          .from("product_variants")
          .delete()
          .in(
            "id",
            removed.map((variant) => variant.id),
          )
          .select("id"),
      );
    }

    for (const [position, variant] of product.variants.entries()) {
      const columns = {
        title: variant.optionValues.join(" / ") || "Default",
        option_values: variant.optionValues,
        sku: variant.sku || null,
        price_cents: variant.price,
        compare_at_price_cents: variant.compareAt,
        weight_grams: variant.weight,
        track_inventory: variant.trackInventory,
        allow_backorder: variant.allowBackorder,
        position,
      };
      const isNew = !variant.id || !existingIds.has(variant.id);
      const variantId = isNew ? crypto.randomUUID() : (variant.id as string);
      const saved = isNew
        ? await db.from("product_variants").insert({ id: variantId, product_id: productId, ...columns })
        : await db.from("product_variants").update(columns).eq("id", variantId);
      if (saved.error) throw new Error(saved.error.message);

      // Stock is only writable through adjust_stock, which records the change in the ledger.
      const before = isNew ? 0 : variant.initialStock;
      if (variant.stock !== before) {
        const adjusted = await db.rpc("adjust_stock", {
          p_variant_id: variantId,
          p_mode: "set",
          p_quantity: Math.min(variant.stock, UNLIMITED_STOCK),
          p_reason: isNew ? "received" : "correction",
          p_note: "Product editor",
        });
        if (adjusted.error) throw new Error(adjusted.error.message);
      }
    }

    await saveImages(db, productId, product.images);
    await saveMemberships(db, productId, product.collectionIds);
  } catch (error) {
    // A half-created product would be confusing, and pressing save again would make a second one.
    if (!id) await db.from("products").delete().eq("id", productId);
    console.error("Saving product failed", error);
    return failed("form", "The product didn't save completely. Check the details and save again.");
  }

  return { ok: true, id: productId };
}

async function saveImages(db: Db, productId: string, images: ImageDraft[]) {
  const current = must(await db.from("product_images").select("id").eq("product_id", productId));
  const kept = new Set(images.map((image) => image.id));
  const gone = current.filter((image) => !kept.has(image.id)).map((image) => image.id);
  // Files stay in the bucket: duplicated products and past orders may point at them.
  if (gone.length) must(await db.from("product_images").delete().in("id", gone).select("id"));
  if (!images.length) return;
  const rows = images.map((image, position) => ({
    id: image.id ?? crypto.randomUUID(),
    product_id: productId,
    path: image.path,
    alt: image.alt,
    width: image.width,
    height: image.height,
    position,
  }));
  must(await db.from("product_images").upsert(rows).select("id"));
}

async function saveMemberships(db: Db, productId: string, collectionIds: string[]) {
  const current = must(await db.from("collection_products").select("collection_id").eq("product_id", productId));
  const currentIds = current.map((row) => row.collection_id);
  const gone = currentIds.filter((collectionId) => !collectionIds.includes(collectionId));
  if (gone.length) {
    const removed = await db.from("collection_products").delete().eq("product_id", productId).in("collection_id", gone);
    if (removed.error) throw new Error(removed.error.message);
  }
  for (const collectionId of collectionIds.filter((value) => !currentIds.includes(value))) {
    // New members go to the end of the collection.
    const last = must(
      await db
        .from("collection_products")
        .select("position")
        .eq("collection_id", collectionId)
        .order("position", { ascending: false })
        .limit(1),
    );
    const added = await db
      .from("collection_products")
      .insert({ collection_id: collectionId, product_id: productId, position: (last[0]?.position ?? -1) + 1 });
    if (added.error) throw new Error(added.error.message);
  }
}

/** Copies a product as a draft. Stock starts at zero and SKUs are cleared because both are unique to the original. */
export async function duplicateProduct(db: Db, id: string): Promise<string> {
  const source = must(
    await db
      .from("products")
      .select("*, product_variants(*), product_images(*), collection_products(collection_id)")
      .eq("id", id)
      .single(),
  );
  const title = `Copy of ${source.title}`;
  const copy = must(
    await db
      .from("products")
      .insert({
        title,
        handle: await freeHandle(db, "products", title),
        description_html: source.description_html,
        status: "draft",
        product_type: source.product_type,
        vendor: source.vendor,
        tags: source.tags,
        option_names: source.option_names,
        care_guide_handle: source.care_guide_handle,
        seo_title: source.seo_title,
        seo_description: source.seo_description,
      })
      .select("id")
      .single(),
  );
  const variants = await db.from("product_variants").insert(
    source.product_variants.map((variant) => ({
      product_id: copy.id,
      title: variant.title,
      option_values: variant.option_values,
      price_cents: variant.price_cents,
      compare_at_price_cents: variant.compare_at_price_cents,
      track_inventory: variant.track_inventory,
      allow_backorder: variant.allow_backorder,
      weight_grams: variant.weight_grams,
      position: variant.position,
    })),
  );
  if (variants.error) throw new Error(variants.error.message);
  if (source.product_images.length) {
    const images = await db.from("product_images").insert(
      source.product_images.map(({ path, alt, width, height, position }) => ({
        product_id: copy.id,
        path,
        alt,
        width,
        height,
        position,
      })),
    );
    if (images.error) throw new Error(images.error.message);
  }
  await saveMemberships(
    db,
    copy.id,
    source.collection_products.map((row) => row.collection_id),
  );
  return copy.id;
}

/** Deletes a product, unless a shopper is busy paying for it. Returns a message when it is refused. */
export async function deleteProduct(db: Db, id: string): Promise<string | null> {
  const held = must(
    await db.from("product_variants").select("id").eq("product_id", id).gt("stock_reserved", 0).limit(1),
  );
  if (held.length) return "This product is in an unpaid checkout. Archive it, or delete it later.";
  const { error } = await db.from("products").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return null;
}
