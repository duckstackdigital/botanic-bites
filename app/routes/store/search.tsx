import { Link } from "react-router";
import { CATALOG_COLUMNS, type CatalogCard } from "~/components/store/catalog.server";
import { CollectionLinks } from "~/components/store/collection-links";
import { ProductGrid } from "~/components/store/product-card";
import { SearchForm } from "~/components/store/search-form";
import { sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { seo } from "~/lib/seo";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/search";

const LIMIT = 48;

/** One LIKE pattern per word. "*" is dropped because the API reads it as a wildcard. */
function searchPatterns(query: string): string[] {
  return (
    query
      .toLowerCase()
      // The search column has no apostrophes either, so "judith's" and "judiths" find the same plant.
      .replace(/['‘’]/g, "")
      .replace(/\*/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8)
      .map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`)
  );
}

type HelpPage = { kind: string; handle: string; title: string };

/** Guides and shop pages whose title mentions every word, such as "delivery". */
async function helpPages(db: Db, patterns: string[]): Promise<HelpPage[]> {
  let query = db
    .from("pages")
    .select("kind, handle, title")
    .eq("is_published", true)
    .lte("published_at", new Date().toISOString());
  for (const pattern of patterns) query = query.ilike("title", pattern);
  return must(await query.order("title").limit(6));
}

const HELP_PATHS: Record<string, string> = { guide: "care-guides", policy: "policies", page: "pages" };

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const patterns = searchPatterns(q);
  if (!patterns.length) return { q, products: [] as CatalogCard[], total: 0, close: false, help: [] };

  let query = db.from("storefront_products").select(CATALOG_COLUMNS, { count: "exact" });
  // Chained filters are ANDed, so every word has to match.
  for (const pattern of patterns) query = query.ilike("search_text", pattern);
  const [result, help] = await Promise.all([
    query.order("in_stock", { ascending: false }).order("published_at", { ascending: false }).limit(LIMIT),
    helpPages(db, patterns),
  ]);
  const exact = must(result) as unknown as CatalogCard[];
  if (exact.length || help.length)
    return { q, products: exact, total: result.count ?? exact.length, close: false, help };

  // Latin names are easy to misspell, so offer the nearest ones before giving up.
  const nearest = must(await db.rpc("closest_products", { p_query: q })) as unknown as CatalogCard[];
  return { q, products: nearest, total: nearest.length, close: nearest.length > 0, help };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  return seo({
    title: loaderData?.q ? `Search: ${loaderData.q}` : "Search",
    description: "Search plants and growing supplies.",
    path: "/search",
    siteUrl: matches[0].loaderData.siteUrl,
    noindex: true,
  });
}

export default function Search({ loaderData }: Route.ComponentProps) {
  const { q, products, total, close, help } = loaderData;
  const found = products.length > 0 || help.length > 0;
  const status = !found
    ? `No matches for “${q}”. Try a shorter word.`
    : close
      ? `No exact matches for “${q}”. Showing the closest.`
      : products.length > 0
        ? `${pluralise(total, "plant or product", "plants and products")} for “${q}”${total > products.length ? `, showing the first ${products.length}. Add a word to narrow it down.` : ""}`
        : `No plants for “${q}”, but this may help.`;
  return (
    <div className="container-page py-8 lg:py-12">
      <h1 className="mb-4 text-3xl font-medium">Search</h1>
      <SearchForm defaultValue={q} />
      {q && (
        <p role="status" className="text-muted-foreground mt-6 mb-4">
          {status}
        </p>
      )}
      {products.length > 0 && (
        <>
          <h2 className="sr-only">Plants and products</h2>
          <ProductGrid products={products} />
        </>
      )}
      {help.length > 0 && (
        <section className={products.length > 0 ? "mt-12 max-w-md" : "max-w-md"}>
          <h2 className="mb-2 text-lg font-medium">Care guides and help</h2>
          <ul className="divide-y border-y">
            {help.map((page) => (
              <li key={`${page.kind}/${page.handle}`}>
                <Link
                  to={`/${HELP_PATHS[page.kind] ?? "pages"}/${page.handle}`}
                  className="flex min-h-12 items-center underline-offset-4 hover:underline"
                >
                  {page.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!found && (
        <section className="mt-8 max-w-md">
          <h2 className="mb-2 text-lg font-medium">Browse by type</h2>
          <CollectionLinks />
        </section>
      )}
    </div>
  );
}
