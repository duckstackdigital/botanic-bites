/**
 * Imports the Shopify product export. Safe to run again: products match on handle,
 * variants on their option values, and images already copied are skipped.
 *
 * npm run import:products -- data/products_export.csv [--env .env.production --yes]
 *   [--dry-run] [--skip-images] [--collections-from https://www.example.com]
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connect, must, run, type ScriptDb } from "../lib/env";
import { copyImage, pool } from "../lib/web";
import { collectionsFromShop, mergeCollections, saveCollections } from "./collections";
import { imageKey, type ParsedProduct, type ParsedVariant, parseProductsCsv } from "./shopify-products";

const UNIQUE_VIOLATION = "23505";

type Counts = Record<
  "productsCreated" | "productsUpdated" | "variants" | "stockSet" | "imagesCopied" | "imagesKept" | "imagesFailed",
  number
>;

type ImageJob = {
  productId: string;
  handle: string;
  src: string;
  alt: string;
  position: number;
  variantId: string | null;
};

async function saveProduct(db: ScriptDb, product: ParsedProduct, counts: Counts): Promise<string> {
  const existing = must(await db.from("products").select("id").eq("handle", product.handle));
  const { id } = must(
    await db
      .from("products")
      .upsert(
        {
          handle: product.handle,
          title: product.title,
          description_html: product.descriptionHtml,
          status: product.status,
          product_type: product.type,
          vendor: product.vendor,
          tags: product.tags,
          option_names: product.optionNames,
          seo_title: product.seoTitle,
          seo_description: product.seoDescription,
        },
        { onConflict: "handle" },
      )
      .select("id")
      .single(),
  );
  if (existing.length) counts.productsUpdated++;
  else counts.productsCreated++;
  return id;
}

/** Returns the variant ids in the same order as `product.variants`. */
async function saveVariants(
  db: ScriptDb,
  productId: string,
  product: ParsedProduct,
  counts: Counts,
  warnings: string[],
): Promise<string[]> {
  const existing = must(
    await db.from("product_variants").select("id, title, option_values").eq("product_id", productId),
  );
  const byOptions = new Map(existing.map((variant) => [JSON.stringify(variant.option_values), variant.id]));
  const ids: string[] = [];

  for (const [position, variant] of product.variants.entries()) {
    const key = JSON.stringify(variant.optionValues);
    const id = await writeVariant(db, productId, byOptions.get(key), variant, position, product.handle, warnings);
    byOptions.delete(key);
    ids.push(id);
    counts.variants++;

    // Stock only ever changes through adjust_stock, so the ledger records the import.
    if (variant.quantity !== null && variant.trackInventory) {
      must(
        await db.rpc("adjust_stock", {
          p_variant_id: id,
          p_mode: "set",
          p_quantity: variant.quantity,
          p_reason: "import",
        }),
      );
      counts.stockSet++;
    }
  }

  for (const [key, id] of byOptions) {
    const title = existing.find((variant) => variant.id === id)?.title ?? key;
    warnings.push(`${product.handle}: variant "${title}" is in the shop but not in the file, check it in the admin`);
  }
  return ids;
}

async function writeVariant(
  db: ScriptDb,
  productId: string,
  id: string | undefined,
  variant: ParsedVariant,
  position: number,
  handle: string,
  warnings: string[],
): Promise<string> {
  const row = {
    title: variant.title,
    option_values: variant.optionValues,
    sku: variant.sku,
    compare_at_price_cents: variant.compareAtCents,
    track_inventory: variant.trackInventory,
    allow_backorder: variant.allowBackorder,
    weight_grams: variant.weightGrams,
    position,
  };
  const write = (sku: string | null) => {
    const values = { ...row, sku };
    const query = id
      ? db
          .from("product_variants")
          // A missing price in the file must not overwrite one already set here.
          .update(variant.priceCents === null ? values : { ...values, price_cents: variant.priceCents })
          .eq("id", id)
      : db.from("product_variants").insert({ ...values, product_id: productId, price_cents: variant.priceCents ?? 0 });
    return query.select("id").single();
  };

  let result = await write(variant.sku);
  if (result.error?.code === UNIQUE_VIOLATION && variant.sku) {
    warnings.push(`${handle}: SKU "${variant.sku}" is already used in the shop, left blank`);
    result = await write(null);
  }
  return must(result).id;
}

/** Adds the product's missing images to the job list and links variants to ones already copied. */
async function planImages(
  db: ScriptDb,
  productId: string,
  product: ParsedProduct,
  variantIds: string[],
  counts: Counts,
): Promise<ImageJob[]> {
  const existing = must(await db.from("product_images").select("id, path, variant_id").eq("product_id", productId));
  const jobs: ImageJob[] = [];
  for (const image of product.images) {
    const index = product.variants.findIndex(
      (variant) => variant.imageSrc && imageKey(variant.imageSrc) === imageKey(image.src),
    );
    const variantId = variantIds[index] ?? null;
    const prefix = `products/${product.handle}/${image.position}.`;
    const copied = existing.find((row) => row.path.startsWith(prefix));
    if (!copied) {
      jobs.push({ ...image, productId, handle: product.handle, variantId });
      continue;
    }
    counts.imagesKept++;
    if (variantId && !copied.variant_id) {
      must(await db.from("product_images").update({ variant_id: variantId }).eq("id", copied.id).select("id"));
    }
  }
  return jobs;
}

async function copyProductImage(db: ScriptDb, job: ImageJob, counts: Counts, warnings: string[]): Promise<void> {
  try {
    const path = await copyImage(db, job.src, `products/${job.handle}/${job.position}`);
    must(
      await db
        .from("product_images")
        .insert({
          product_id: job.productId,
          variant_id: job.variantId,
          path,
          alt: job.alt,
          position: job.position - 1,
        })
        .select("id"),
    );
    counts.imagesCopied++;
  } catch (error) {
    counts.imagesFailed++;
    warnings.push(`${job.handle}: image ${job.position} not copied, ${(error as Error).message}`);
  }
}

run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      env: { type: "string" },
      yes: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "skip-images": { type: "boolean", default: false },
      "collections-from": { type: "string" },
    },
  });
  const file = positionals[0];
  if (!file) throw new Error("Usage: npm run import:products -- <products_export.csv> [--dry-run]");

  const { products, warnings } = parseProductsCsv(readFileSync(file, "utf8"));
  const target = values["dry-run"] ? null : connect(values.env, values.yes);

  const origin = values["collections-from"];
  // Read last, because Shopify can ask for a minute's wait between collections.
  const readCollections = async () => {
    if (origin) console.log("  Reading collections from the old shop, up to a minute each");
    return mergeCollections(products, origin ? await collectionsFromShop(origin, warnings) : []);
  };

  const counts: Counts = {
    productsCreated: 0,
    productsUpdated: 0,
    variants: 0,
    stockSet: 0,
    imagesCopied: 0,
    imagesKept: 0,
    imagesFailed: 0,
  };

  if (!target) {
    const collections = await readCollections();
    console.log("\nDry run: nothing was written.");
    console.table({
      products: products.length,
      variants: products.reduce((sum, product) => sum + product.variants.length, 0),
      images: products.reduce((sum, product) => sum + product.images.length, 0),
      ...Object.fromEntries(
        (["active", "unlisted", "draft", "archived"] as const).map((status) => [
          `  ${status}`,
          products.filter((product) => product.status === status).length,
        ]),
      ),
      collections: collections.length,
    });
  } else {
    const { db } = target;
    const productIds = new Map<string, string>();
    const jobs: ImageJob[] = [];
    for (const [index, product] of products.entries()) {
      try {
        const productId = await saveProduct(db, product, counts);
        productIds.set(product.handle, productId);
        const variantIds = await saveVariants(db, productId, product, counts, warnings);
        if (!values["skip-images"]) jobs.push(...(await planImages(db, productId, product, variantIds, counts)));
      } catch (error) {
        warnings.push(`${product.handle}: not fully imported, ${(error as Error).message}`);
      }
      if ((index + 1) % 10 === 0) console.log(`  ${index + 1} of ${products.length} products`);
    }
    if (jobs.length) console.log(`  Copying ${jobs.length} images`);
    await pool(jobs, 4, (job) => copyProductImage(db, job, counts, warnings));
    const collectionCount = await saveCollections(db, await readCollections(), productIds);

    console.log("\nImport finished.");
    console.table({ ...counts, collections: collectionCount });
  }

  if (warnings.length) {
    console.log(`\n${warnings.length} things to check:`);
    for (const warning of warnings) console.log(`  - ${warning}`);
  }
});
