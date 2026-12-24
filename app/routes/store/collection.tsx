import { useEffect, useRef } from "react";
import { data, Form, Link, redirect, useRouteLoaderData, useSubmit } from "react-router";
import { CATALOG_COLUMNS, type CatalogCard } from "~/components/store/catalog.server";
import { DraftBanner } from "~/components/store/draft-banner";
import { isAllCollection } from "~/components/store/matching";
import { publicImageUrl } from "~/components/store/media.server";
import { StoreErrorBoundary } from "~/components/store/not-found-view";
import { ProductGrid } from "~/components/store/product-card";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { pluralise } from "~/lib/format";
import { htmlToText } from "~/lib/sanitize";
import { breadcrumbJsonLd, seo, truncate } from "~/lib/seo";
import { type Db, must } from "~/lib/supabase.server";
import { cn } from "~/lib/utils";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/collection";

const PAGE_SIZE = 24;
const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price, low to high" },
  { value: "price-desc", label: "Price, high to low" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

type Listing = { handle: string; sort: Sort; inStock: boolean; page: number };

async function listProducts(db: Db, { handle, sort, inStock, page }: Listing) {
  const everything = isAllCollection(handle);
  // Inside a real collection "featured" means the order staff arranged by hand.
  const manual = sort === "featured" && !everything;
  const from = (page - 1) * PAGE_SIZE;

  let query = db
    .from("storefront_products")
    .select(CATALOG_COLUMNS, { count: "exact" })
    .order("in_stock", { ascending: false });
  if (!everything) query = query.contains("collection_handles", [handle]);
  if (inStock) query = query.eq("in_stock", true);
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
  const inStock = url.searchParams.get("in_stock") === "1";
  const page = Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1);

  const [found, listing] = await Promise.all([
    db
      .from("collections")
      .select("handle, title, description_html, image_path, seo_title, seo_description, is_published")
      .eq("handle", handle)
      .maybeSingle(),
    listProducts(db, { handle, sort, inStock, page }),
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
    sort,
    inStock,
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
  const { handle, title, descriptionHtml, draft, sort, inStock, page, products, total } = loaderData;
  const submit = useSubmit();
  const filters = useRef<HTMLFormElement>(null);
  // Keeps the controls matching the address after back and forward, without remounting them and losing focus.
  useEffect(() => {
    const form = filters.current;
    if (!form) return;
    const select = form.querySelector("select");
    const checkbox = form.querySelector<HTMLInputElement>("input[type=checkbox]");
    if (select) select.value = sort;
    if (checkbox) checkbox.checked = inStock;
  }, [sort, inStock]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (target: number) => {
    const query = new URLSearchParams();
    if (sort !== "featured") query.set("sort", sort);
    if (inStock) query.set("in_stock", "1");
    if (target > 1) query.set("page", String(target));
    const text = query.toString();
    return `/collections/${handle}${text ? `?${text}` : ""}`;
  };

  return (
    <div className="container-page py-6 lg:py-10">
      {draft && <DraftBanner />}
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-3xl font-medium lg:text-4xl">{title}</h1>
        <p role="status" className="text-muted-foreground">
          {pluralise(total, "product")}
        </p>
      </div>
      {descriptionHtml && (
        <div
          className="rich-text text-muted-foreground mt-3 max-w-prose"
          dangerouslySetInnerHTML={{ __html: descriptionHtml }}
        />
      )}
      <SiblingLinks current={handle} />

      <Form
        key={handle}
        ref={filters}
        method="get"
        onChange={(event) => submit(event.currentTarget, { preventScrollReset: true })}
        className="mt-2 mb-5 flex items-center justify-between gap-3"
      >
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="in_stock" value="1" defaultChecked={inStock} className="accent-brand size-5" />
          In stock only
        </label>
        <div className="flex items-center gap-2">
          <NativeSelect name="sort" defaultValue={sort} aria-label="Sort by">
            {SORTS.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <noscript>
            <Button type="submit" variant="outline">
              Apply
            </Button>
          </noscript>
        </div>
      </Form>

      <h2 className="sr-only">Products</h2>

      {products.length ? (
        <ProductGrid products={products} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{inStock ? "Nothing in stock here right now" : "Nothing here yet"}</EmptyTitle>
            <EmptyDescription>
              {inStock
                ? "Show sold-out plants to ask for an email when they return."
                : "Have a look at everything else in the shop."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to={inStock || page > 1 ? `/collections/${handle}` : "/collections/shop-all"}>
                {inStock ? "Show sold-out plants" : page > 1 ? "Go to the first page" : "Shop all plants"}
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

function SiblingLinks({ current }: { current: string }) {
  const collections = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.collections ?? [];
  const nav = useRef<HTMLElement>(null);

  // On phones the current tab can sit off to the right, which looks like nothing is selected.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs again when another collection opens
  useEffect(() => {
    const active = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (active) nav.current?.scrollTo({ left: active.offsetLeft - 16 });
  }, [current]);

  if (collections.length < 2) return null;
  const links = [
    { handle: "shop-all", title: "Shop all" },
    ...collections.filter((collection) => !isAllCollection(collection.handle)),
  ];
  return (
    <nav
      ref={nav}
      aria-label="Collections"
      className="no-scrollbar relative -mx-4 mt-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex w-max gap-5">
        {links.map((collection) => (
          <li key={collection.handle}>
            <Link
              to={`/collections/${collection.handle}`}
              aria-current={collection.handle === current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center border-b-2 whitespace-nowrap",
                collection.handle === current ? "border-brand" : "text-muted-foreground border-transparent",
              )}
            >
              {collection.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
