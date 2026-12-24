import { publicImageUrl } from "~/components/store/media.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { absoluteUrl } from "~/lib/seo";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/sitemap";

type Entry = { path: string; lastmod?: string; image?: string | null };

const PREFIX: Record<string, string> = { guide: "/care-guides", page: "/pages", policy: "/policies" };

const escapeXml = (text: string) => text.replace(/[<>&'"]/g, (char) => `&#${char.charCodeAt(0)};`);

export async function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const now = new Date().toISOString();
  // Filtered explicitly so that a signed-in staff member never gets drafts listed.
  const [products, collections, pages] = await Promise.all([
    db
      .from("products")
      .select("handle, updated_at, product_images(path, position)")
      .eq("status", "active")
      .lte("published_at", now)
      .order("position", { referencedTable: "product_images" })
      .limit(1, { referencedTable: "product_images" }),
    db.from("collections").select("handle, updated_at").eq("is_published", true),
    db.from("pages").select("kind, handle, updated_at").eq("is_published", true).lte("published_at", now),
  ]);

  const fixed = ["/", "/collections", "/collections/shop-all", "/care-guides", "/pages/contact"];
  const entries: Entry[] = [
    ...fixed.map((path) => ({ path })),
    ...must(collections)
      .filter((row) => row.handle !== "shop-all")
      .map((row) => ({ path: `/collections/${row.handle}`, lastmod: row.updated_at })),
    ...must(products).map((row) => ({
      path: `/products/${row.handle}`,
      lastmod: row.updated_at,
      image: publicImageUrl(env, row.product_images[0]?.path),
    })),
    ...must(pages)
      .map((row) => ({ path: `${PREFIX[row.kind]}/${row.handle}`, lastmod: row.updated_at }))
      .filter((entry) => !fixed.includes(entry.path)),
  ];

  const urls = entries.map(({ path, lastmod, image }) =>
    [
      "<url>",
      `<loc>${escapeXml(absoluteUrl(env.SITE_URL, path))}</loc>`,
      lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : "",
      image ? `<image:image><image:loc>${escapeXml(image)}</image:loc></image:image>` : "",
      "</url>",
    ].join(""),
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls,
    "</urlset>",
  ].join("\n");

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
