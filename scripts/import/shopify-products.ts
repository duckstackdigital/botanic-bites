/** Turns a Shopify product export into typed products. Pure: no files, network or database. */
import { parseMoney, slugify } from "~/lib/format";
import { cleanHtml } from "~/lib/sanitize";
import { type CsvRow, columns, readCsv, unquote } from "../lib/csv";

/** Classic header first, then the names Shopify uses in newer exports. */
const ALIASES = {
  handle: ["handle", "url handle"],
  title: ["title"],
  body: ["body (html)", "description"],
  vendor: ["vendor"],
  type: ["type"],
  tags: ["tags"],
  published: ["published", "published on online store"],
  status: ["status"],
  option1Name: ["option1 name"],
  option1Value: ["option1 value"],
  option2Name: ["option2 name"],
  option2Value: ["option2 value"],
  option3Name: ["option3 name"],
  option3Value: ["option3 value"],
  sku: ["variant sku", "sku"],
  grams: ["variant grams", "weight value (grams)"],
  tracker: ["variant inventory tracker", "inventory tracker"],
  quantity: ["variant inventory qty", "inventory quantity"],
  policy: ["variant inventory policy", "continue selling when out of stock"],
  price: ["variant price", "price"],
  compareAt: ["variant compare at price", "compare-at price"],
  imageSrc: ["image src", "product image url"],
  imagePosition: ["image position"],
  imageAlt: ["image alt text"],
  variantImage: ["variant image", "variant image url"],
  seoTitle: ["seo title"],
  seoDescription: ["seo description"],
} as const;

export type ParsedVariant = {
  optionValues: string[];
  title: string;
  sku: string | null;
  priceCents: number | null;
  compareAtCents: number | null;
  /** null when the export has no number, so stock is left as it is. */
  quantity: number | null;
  trackInventory: boolean;
  allowBackorder: boolean;
  weightGrams: number;
  imageSrc: string | null;
};

export type ParsedImage = { src: string; alt: string; position: number };

export type ParsedProduct = {
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string;
  type: string;
  tags: string[];
  status: "draft" | "active" | "unlisted" | "archived";
  optionNames: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  variants: ParsedVariant[];
  images: ParsedImage[];
};

export type ParsedCatalogue = { products: ParsedProduct[]; warnings: string[] };

type Read = ReturnType<typeof columns<keyof typeof ALIASES>>;

/** Identifies an image regardless of the ?v= cache number on its URL. */
export const imageKey = (src: string) => src.split("?")[0] ?? src;

export function parseProductsCsv(text: string): ParsedCatalogue {
  const csv = readCsv(text);
  const col: Read = columns(csv, ALIASES);
  if (!col.has("handle") || !col.has("title")) {
    throw new Error("This is not a Shopify product export: the Handle and Title columns are missing.");
  }

  const warnings: string[] = [];
  const groups = new Map<string, CsvRow[]>();
  for (const row of csv.rows) {
    const raw = col.get(row, "handle");
    if (!raw) continue;
    const group = groups.get(raw);
    if (group) group.push(row);
    else groups.set(raw, [row]);
  }

  const skus = new Set<string>();
  const products: ParsedProduct[] = [];
  for (const [rawHandle, rows] of groups) {
    const main = rows.find((row) => col.get(row, "title"));
    const handle = slugify(rawHandle);
    if (!main || !handle) {
      warnings.push(`${rawHandle}: skipped, it has no title or usable handle`);
      continue;
    }
    if (handle !== rawHandle) warnings.push(`${rawHandle}: web address changes to /products/${handle}`);

    const product = parseProduct(handle, main, rows, col, warnings);
    for (const variant of product.variants) {
      if (!variant.sku) continue;
      if (skus.has(variant.sku)) {
        warnings.push(`${handle}: duplicate SKU "${variant.sku}", left blank on this variant`);
        variant.sku = null;
      } else {
        skus.add(variant.sku);
      }
    }
    products.push(product);
  }
  return { products, warnings };
}

function parseProduct(handle: string, main: CsvRow, rows: CsvRow[], col: Read, warnings: string[]): ParsedProduct {
  const rawNames = [col.get(main, "option1Name"), col.get(main, "option2Name"), col.get(main, "option3Name")];
  const isDefault =
    !rawNames[0] || (rawNames[0].toLowerCase() === "title" && col.get(main, "option1Value") === "Default Title");
  const optionNames = isDefault ? [] : rawNames.filter(Boolean);

  const variants: ParsedVariant[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    // Rows holding only an extra image have neither a price nor an option value.
    if (row !== main && !col.get(row, "price") && !col.get(row, "option1Value")) continue;
    const variant = parseVariant(row, optionNames, col);
    const key = JSON.stringify(variant.optionValues);
    if (seen.has(key)) {
      warnings.push(`${handle}: two variants called "${variant.title}", only the first is kept`);
      continue;
    }
    seen.add(key);
    if (variant.priceCents === null) warnings.push(`${handle}: ${variant.title} has no price`);
    if (variant.trackInventory && variant.quantity === null) {
      warnings.push(`${handle}: ${variant.title} has no stock quantity in the file, set it in Admin > Inventory`);
    }
    variants.push(variant);
  }

  const title = col.get(main, "title");
  const images = parseImages(rows, variants, col).map((image) =>
    // The shop shows the name by itself when a photo has no description.
    isCopyOf(title, image.alt) ? { ...image, alt: "" } : image,
  );
  if (images.length === 0) warnings.push(`${handle}: no image`);

  let status = parseStatus(col.get(main, "status"), col.get(main, "published"));
  if (status !== "draft" && status !== "archived" && variants.some((variant) => variant.priceCents === null)) {
    status = "draft";
    warnings.push(`${handle}: saved as a draft until every variant has a price`);
  }

  return {
    handle,
    title,
    descriptionHtml: cleanHtml(col.get(main, "body")),
    vendor: col.get(main, "vendor") || "Botanic Bites",
    type: col.get(main, "type"),
    tags: col
      .get(main, "tags")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    status,
    optionNames,
    ...parseSeo(title, col.get(main, "seoTitle"), col.get(main, "seoDescription")),
    variants,
    images,
  };
}

/** Longer than any search result. Shops full of these have an app that copies the whole description. */
const MAX_SEARCH_DESCRIPTION = 320;

/** True for the product's own name, with or without the shop's name after it. */
function isCopyOf(title: string, text: string): boolean {
  const letters = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const withoutShop = text.replace(/\s+[-–|]\s+[^-–|]+$/, "");
  return [text, withoutShop].some((value) => letters(value) === letters(title));
}

/** Keeps search texts someone wrote. Copies are left empty, so they follow the product when it is edited. */
function parseSeo(title: string, seoTitle: string, seoDescription: string) {
  return {
    seoTitle: isCopyOf(title, seoTitle) ? null : seoTitle || null,
    seoDescription: seoDescription.length > MAX_SEARCH_DESCRIPTION ? null : seoDescription || null,
  };
}

function parseStatus(status: string, published: string): ParsedProduct["status"] {
  const value = status.toLowerCase();
  const hidden = published.toLowerCase() === "false";
  if (value === "archived") return "archived";
  if (value === "draft" || hidden) return "draft";
  return value === "unlisted" ? "unlisted" : "active";
}

function parseVariant(row: CsvRow, optionNames: string[], col: Read): ParsedVariant {
  const optionValues = [col.get(row, "option1Value"), col.get(row, "option2Value"), col.get(row, "option3Value")].slice(
    0,
    optionNames.length,
  );
  const quantity = col.get(row, "quantity");
  const compareAt = parseMoney(col.get(row, "compareAt"));
  const policy = col.get(row, "policy").toLowerCase();
  // Without a tracker column at all, a quantity is the only sign that stock is counted.
  const trackInventory = col.has("tracker") ? col.get(row, "tracker") !== "" : quantity !== "";

  return {
    optionValues,
    title: optionValues.join(" / ") || "Default",
    sku: unquote(col.get(row, "sku")) || null,
    priceCents: parseMoney(col.get(row, "price")),
    compareAtCents: compareAt || null,
    quantity: /^-?\d+$/.test(quantity) ? Number(quantity) : null,
    trackInventory,
    allowBackorder: policy === "continue" || policy === "true",
    weightGrams: Math.max(0, Math.round(Number(col.get(row, "grams")) || 0)),
    imageSrc: col.get(row, "variantImage") || null,
  };
}

function parseImages(rows: CsvRow[], variants: ParsedVariant[], col: Read): ParsedImage[] {
  const found = new Map<string, ParsedImage>();
  const add = (src: string, alt: string, order: number) => {
    if (src && !found.has(imageKey(src))) found.set(imageKey(src), { src, alt, position: order });
  };
  rows.forEach((row, index) => {
    add(col.get(row, "imageSrc"), col.get(row, "imageAlt"), Number(col.get(row, "imagePosition")) || index + 1);
  });
  // A variant photo that is not in the gallery goes at the end of it.
  variants.forEach((variant, index) => {
    add(variant.imageSrc ?? "", "", 1000 + index);
  });

  return [...found.values()]
    .sort((a, b) => a.position - b.position)
    .map((image, index) => ({ ...image, position: index + 1 }));
}
