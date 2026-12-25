import { data, Link, redirect, useRouteLoaderData, useSearchParams } from "react-router";
import { SpotIcon } from "~/components/spot-icon";
import { CATALOG_COLUMNS, type CatalogCard } from "~/components/store/catalog.server";
import { DraftBanner } from "~/components/store/draft-banner";
import { isAllCollection } from "~/components/store/matching";
import { publicImageUrl } from "~/components/store/media.server";
import { StoreErrorBoundary } from "~/components/store/not-found-view";
import { ProductGrid } from "~/components/store/product-card";
import { searchPatterns } from "~/components/store/search-patterns";
import { type Filters, ShopToolbar, SORTS } from "~/components/store/shop-toolbar";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { parseMoney } from "~/lib/format";
import { htmlToText } from "~/lib/sanitize";
import { breadcrumbJsonLd, seo, truncate } from "~/lib/seo";
import { type Db, must } from "~/lib/supabase.server";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/collection";

const PAGE_SIZE = 24;
type Listing = Filters & { handle: string; page: number };

async function listProducts(db: Db, { handle, q, types, from: low, to: high, sort, page }: Listing) {
  const everything = isAllCollection(handle);
  // Inside a real collection "featured" means the order staff arranged by hand.
  const manual = sort === "featured" && !everything;
  const from = (page - 1) * PAGE_SIZE;

  let query = db
    .from("storefront_products")
    .select(CATALOG_COLUMNS, { count: "exact" })
    .order("in_stock", { ascending: false });
  if (!everything) query = query.contains("collection_handles", [handle]);
  else if (types.length) query = query.overlaps("collection_handles", types);
  // Chained filters are ANDed, so every word has to match.
  for (const pattern of searchPatterns(q)) query = query.ilike("search_text", pattern);
  const min = parseMoney(low);
  const max = parseMoney(high);
  if (min !== null) query = query.gte("price_min_cents", min);
  if (max !== null) query = query.lte("price_min_cents", max);
  if (sort === "featured") query = query.order("is_featured", { ascending: false });
  if (sort === "price-asc" || sort === "price-desc") {
    query = query.order("price_min_cents", { ascending: sort === "price-asc" });
  }
  query = query.order("published_at", { ascending: false }).order("id");

  const [result, positions] = await Promise.all([
    manual ? query.limit(1000) : query.range(from, from + PAGE_SIZE - 1),
    manual
      ? db
          .from("collection_products")
          .select("product_id, position, collections!inner(handle)")
          .eq("collections.handle", handle)
      : null,
  ]);
  // A page past the end is an empty list, not a failure.
  if (result.error && result.error.code !== "PGRST103") throw new Error(result.error.message);
  let products = (result.data ?? []) as unknown as CatalogCard[];
  if (positions) {
    const order = new Map(must(positions).map((row) => [row.product_id, row.position]));
    products = products
      .sort((a, b) => Number(b.in_stock) - Number(a.in_stock) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .slice(from, from + PAGE_SIZE);
  }
  return { products, total: result.count ?? 0 };
}

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const { handle } = params;
  const sort = SORTS.find((option) => option.value === url.searchParams.get("sort"))?.value ?? "featured";
  const read = (name: string) => (url.searchParams.get(name) ?? "").trim().slice(0, 100);
  const filters: Filters = {
    q: read("q"),
    // A collection page is already about one plant, which shows as ticked.
    types: isAllCollection(handle)
      ? url.searchParams
          .getAll("type")
          .filter((type) => /^[a-z0-9-]+$/.test(type))
          .slice(0, 20)
      : [handle],
    from: read("price_from"),
    to: read("price_to"),
    sort,
  };
  const page = Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1);

  const [found, listing] = await Promise.all([
    db
      .from("collections")
      .select("handle, title, description_html, image_path, seo_title, seo_description, is_published")
      .eq("handle", handle)
      .maybeSingle(),
    listProducts(db, { ...filters, handle, page }),
  ]);
  if (found.error) throw new Error(found.error.message);
  const collection = found.data;
  // An old shop address that the care guides still link to.
  if (!collection && handle === "carnivorous-plants") throw redirect("/collections/shop-all", 301);
  if (!collection && !isAllCollection(handle)) throw data(null, { status: 404 });

  const title = collection?.title ?? "Shop all";
  const description =
    collection?.seo_description ||
    truncate(htmlToText(collection?.description_html ?? "")) ||
    `${title}: carnivorous plants and supplies, delivered in South Africa or collected in person.`;

  return {
    handle,
    title,
    descriptionHtml: collection?.description_html ?? "",
    draft: collection ? !collection.is_published : false,
    filters,
    page,
    ...listing,
    meta: {
      title: collection?.seo_title || title,
      description,
      image: publicImageUrl(env, collection?.image_path ?? listing.products[0]?.image_path),
    },
  };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "Not found | Botanic Bites" }];
  const { siteUrl } = matches[0].loaderData;
  const path = `/collections/${loaderData.handle}`;
  return [
    ...seo({
      ...loaderData.meta,
      // Each page of results is its own canonical address; sort and filter are not.
      path: loaderData.page > 1 ? `${path}?page=${loaderData.page}` : path,
      siteUrl,
      noindex: loaderData.draft,
    }),
    breadcrumbJsonLd(siteUrl, [
      { name: "Home", path: "/" },
      { name: "Collections", path: "/collections" },
      { name: loaderData.title, path },
    ]),
  ];
}

export const ErrorBoundary = StoreErrorBoundary;

export default function Collection({ loaderData }: Route.ComponentProps) {
  const { handle, title, descriptionHtml, draft, filters, page, products, total } = loaderData;
  const { q, types, from, to } = filters;
  const collections = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.collections ?? [];
  const [searchParams] = useSearchParams();
  const filtered = Boolean(q || from || to || (isAllCollection(handle) && types.length));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (target: number) => {
    const query = new URLSearchParams(searchParams);
    if (target > 1) query.set("page", String(target));
    else query.delete("page");
    const text = query.toString();
    return `/collections/${handle}${text ? `?${text}` : ""}`;
  };

  return (
    <div className="container-page py-8 lg:py-14">
      {draft && <DraftBanner />}
      <div className="mb-6 text-center lg:mb-10">
        <h1 className="text-3xl font-medium lg:text-4xl">{q ? "Search results" : title}</h1>
        {descriptionHtml && !q && (
          <div
            className="rich-text text-muted-foreground mx-auto mt-3 max-w-prose"
            dangerouslySetInnerHTML={{ __html: descriptionHtml }}
          />
        )}
      </div>

      <ShopToolbar
        {...filters}
        handle={handle}
        typeOptions={collections.filter((collection) => !isAllCollection(collection.handle))}
        total={total}
      />

      <h2 className="sr-only">Products</h2>

      {products.length ? (
        <ProductGrid products={products} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia>
              <SpotIcon name="empty-box" />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "Nothing matches" : "Nothing here yet"}</EmptyTitle>
            <EmptyDescription>
              {filtered ? "Try a shorter word or clear a filter." : "Have a look at everything else in the shop."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to={filtered || page > 1 ? `/collections/${handle}` : "/collections/shop-all"}>
                {filtered ? "Clear filters" : page > 1 ? "Go to the first page" : "Shop all plants"}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-10 flex items-center justify-between gap-3 sm:justify-center">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link to={pageHref(page - 1)} rel="prev">
                Previous
              </Link>
            </Button>
          ) : (
            <Button variant="outline" disabled>
              Previous
            </Button>
          )}
          <span aria-current="page" className="text-sm tabular-nums">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link to={pageHref(page + 1)} rel="next">
                Next
              </Link>
            </Button>
          ) : (
            <Button variant="outline" disabled>
              Next
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
