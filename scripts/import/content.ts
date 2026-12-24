/**
 * Copies care guides, the shipping page and the policies from the live shop.
 *
 * npm run import:content -- https://www.botanicbites.co.za [--env .env.production --yes] [--dry-run] [--force]
 */
import { parseArgs } from "node:util";
import { decodeEntities } from "~/lib/entities";
import { connect, must, run, type ScriptDb } from "../lib/env";
import { copyImage, politeFetch } from "../lib/web";
import { type ContentPage, parseAtom, parsePolicy, prepareBody } from "./shopify-content";

const POLICIES = ["refund-policy", "privacy-policy", "terms-of-service"];

async function collect(origin: string, warnings: string[]): Promise<ContentPage[]> {
  const pages: ContentPage[] = [];
  const read = async (path: string, handle: (text: string) => ContentPage[]) => {
    try {
      const found = handle(await (await politeFetch(new URL(path, origin).href)).text());
      if (found.length === 0) warnings.push(`Nothing found at ${path}`);
      pages.push(...found);
    } catch (error) {
      warnings.push(`Could not read ${path} (${(error as Error).message})`);
    }
  };

  await read("/blogs/news.atom", parseAtom);
  await read("/pages/shipping-pickup-policy.json", (text) => {
    const { page } = JSON.parse(text) as {
      page: { handle: string; title: string; body_html: string; published_at: string };
    };
    const { handle, title, body_html: bodyHtml, published_at: publishedAt } = page;
    return [{ kind: "page", handle, title, excerpt: "", bodyHtml, publishedAt }];
  });
  for (const handle of POLICIES) {
    await read(`/policies/${handle}`, (text) => {
      const page = parsePolicy(text, handle);
      return page ? [page] : [];
    });
  }
  return pages;
}

/** Moves images into our own storage, so nothing breaks when the old shop closes. */
async function copyBodyImages(db: ScriptDb, page: ContentPage, body: string, origin: string, warnings: string[]) {
  let result = body;
  const sources = [...new Set([...body.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((match) => match[1] ?? ""))];
  for (const [index, source] of sources.entries()) {
    try {
      const url = new URL(decodeEntities(source), origin).href;
      const path = await copyImage(db, url, `pages/${page.handle}/${index + 1}`);
      result = result.replaceAll(
        `src="${source}"`,
        `src="${db.storage.from("media").getPublicUrl(path).data.publicUrl}"`,
      );
    } catch (error) {
      warnings.push(`${page.handle}: an image was not copied, ${(error as Error).message}`);
    }
  }
  return result;
}

async function savePage(
  db: ScriptDb,
  page: ContentPage,
  origin: string,
  force: boolean,
  warnings: string[],
): Promise<"added" | "updated" | "unchanged" | "kept your edit"> {
  const [existing] = must(await db.from("pages").select("*").eq("kind", page.kind).eq("handle", page.handle));
  // The database bumps updated_at on every change, so a difference means someone edited it here.
  if (existing && existing.updated_at !== existing.created_at && !force) return "kept your edit";

  const body = await copyBodyImages(db, page, prepareBody(page.bodyHtml, origin), origin, warnings);
  if (existing && existing.title === page.title && existing.excerpt === page.excerpt && existing.body_html === body) {
    return "unchanged";
  }
  // Replaced rather than updated, so created_at and updated_at match again for the next run.
  if (existing) must(await db.from("pages").delete().eq("id", existing.id).select("id"));
  const row = {
    kind: page.kind,
    handle: page.handle,
    title: page.title,
    excerpt: page.excerpt,
    body_html: body,
    ...(page.publishedAt ? { published_at: page.publishedAt } : {}),
    ...(existing
      ? {
          image_path: existing.image_path,
          seo_title: existing.seo_title,
          seo_description: existing.seo_description,
          is_published: existing.is_published,
        }
      : {}),
  };
  const inserted = await db.from("pages").insert(row).select("id");
  if (inserted.error && existing) await db.from("pages").insert(existing);
  must(inserted);
  return existing ? "updated" : "added";
}

run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      env: { type: "string" },
      yes: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
    },
  });
  const origin = positionals[0];
  if (!origin) throw new Error("Usage: npm run import:content -- https://www.your-shop.co.za");

  const target = values["dry-run"] ? null : connect(values.env, values.yes);
  const warnings: string[] = [];
  const pages = await collect(origin, warnings);
  const report: { kind: string; handle: string; result: string }[] = [];

  for (const page of pages) {
    let result = "would import";
    if (target) {
      try {
        result = await savePage(target.db, page, origin, values.force, warnings);
      } catch (error) {
        result = "failed";
        warnings.push(`${page.handle}: ${(error as Error).message}`);
      }
    }
    report.push({ kind: page.kind, handle: page.handle, result });
  }

  console.log(target ? "\nImport finished." : "\nDry run: nothing was written.");
  console.table(report);
  for (const warning of warnings) console.log(`  - ${warning}`);
});
