import { CATALOG_COLUMNS, type CatalogCard } from "~/components/store/catalog.server";
import { CollectionLinks } from "~/components/store/collection-links";
import { ProductGrid } from "~/components/store/product-card";
import { SearchForm } from "~/components/store/search-form";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { seo } from "~/lib/seo";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/search";

const LIMIT = 48;

/** One LIKE pattern per word. "*" is dropped because the API reads it as a wildcard. */
function searchPatterns(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/\*/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`);
}

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const patterns = searchPatterns(q);
  if (!patterns.length) return { q, products: [] as CatalogCard[], total: 0 };

  let query = db.from("storefront_products").select(CATALOG_COLUMNS, { count: "exact" });
  // Chained filters are ANDed, so every word has to match.
  for (const pattern of patterns) query = query.ilike("search_text", pattern);
  const result = await query
    .order("in_stock", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(LIMIT);
  const products = must(result) as unknown as CatalogCard[];
  return { q, products, total: result.count ?? products.length };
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
  const { q, products, total } = loaderData;
  return (
    <div className="container-page py-8 lg:py-12">
      <h1 className="mb-4 text-3xl font-medium">Search</h1>
      <SearchForm defaultValue={q} />
      {products.length > 0 ? (
        <>
          <h2 className="sr-only">Results</h2>
          <p role="status" className="text-muted-foreground mt-6 mb-4 text-sm">
            {pluralise(total, "result")} for “{q}”
            {total > products.length && `, showing the first ${products.length}. Add a word to narrow it down.`}
          </p>
          <ProductGrid products={products} />
        </>
      ) : (
        <Empty className="mt-8 border">
          <EmptyHeader>
            <EmptyTitle role="status">{q ? `No matches for “${q}”` : "What are you looking for?"}</EmptyTitle>
            <EmptyDescription>
              {q ? "Try a shorter word, or browse a collection." : "Type a plant name, or browse a collection."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="max-w-xl">
            <CollectionLinks />
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
}
