import { data, Link, type ShouldRevalidateFunctionArgs, useRouteLoaderData, useSearchParams } from "react-router";
import { Breadcrumbs } from "~/components/store/breadcrumbs";
import { AddToCartForm, MobileBuyBar, StockAlertForm, useAddToCart } from "~/components/store/buy-box";
import { allCards, publishedCollections, publishedGuides } from "~/components/store/catalog.server";
import { DraftBanner } from "~/components/store/draft-banner";
import { isAllCollection, mentions } from "~/components/store/matching";
import { publicImageUrl } from "~/components/store/media.server";
import { StoreErrorBoundary } from "~/components/store/not-found-view";
import { ProductGrid } from "~/components/store/product-card";
import { ProductGallery } from "~/components/store/product-gallery";
import { VariantPicker } from "~/components/store/variant-picker";
import { pickVariant, type Variant } from "~/components/store/variants";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { formatMoney } from "~/lib/format";
import { htmlToText } from "~/lib/sanitize";
import { absoluteUrl, breadcrumbJsonLd, seo, truncate } from "~/lib/seo";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/product";

const LOW_STOCK = 3;

export async function loader({ context, params }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const [found, catalog, collections, guides] = await Promise.all([
    db
      .from("products")
      // available_units is a computed column, so the stock rule stays in the database.
      .select(
        "*, product_variants(id, title, option_values, sku, price_cents, compare_at_price_cents, available_units), product_images(id, path, alt, variant_id)",
      )
      .eq("handle", params.handle)
      .order("position", { referencedTable: "product_variants" })
      .order("position", { referencedTable: "product_images" })
      .maybeSingle(),
    allCards(db),
    publishedCollections(db),
    publishedGuides(db),
  ]);
  if (found.error) throw new Error(found.error.message);
  const product = found.data as unknown as
    | (Omit<NonNullable<typeof found.data>, "product_variants" | "product_images"> & {
        product_variants: Variant[];
        product_images: { id: string; path: string; alt: string; variant_id: string | null }[];
      })
    | null;
  // Row level security hides drafts from shoppers, so anything returned here may be shown.
  if (!product?.product_variants.length) throw data(null, { status: 404 });

  const draft = product.status !== "active" || !product.published_at || new Date(product.published_at) > new Date();
  const memberOf = new Set(catalog.find((card) => card.id === product.id)?.collection_handles);
  const ownCollections = collections.filter((c) => memberOf.has(c.handle) && !isAllCollection(c.handle));
  const collection = ownCollections[0] ?? null;

  const subjects = [product.product_type, ...ownCollections.map((c) => c.title)];
  const guide =
    guides.find((g) => g.handle === product.care_guide_handle) ??
    guides.find((g) => subjects.some((subject) => mentions(`${g.title} ${g.handle}`, subject)));

  const related = catalog
    .filter((card) => card.id !== product.id && (!collection || card.collection_handles.includes(collection.handle)))
    .slice(0, 4);

  return {
    product: {
      handle: product.handle,
      title: product.title,
      vendor: product.vendor,
      descriptionHtml: product.description_html,
      optionNames: product.option_names,
      variants: product.product_variants,
      images: product.product_images.map(({ variant_id, ...image }) => ({ ...image, variantId: variant_id })),
    },
    draft,
    collection: collection && { handle: collection.handle, title: collection.title },
    guide: guide ? { handle: guide.handle, title: guide.title } : null,
    related,
    meta: {
      title: product.seo_title || product.title,
      description: product.seo_description || truncate(htmlToText(product.description_html)) || product.title,
      images: product.product_images.slice(0, 6).flatMap((image) => publicImageUrl(env, image.path) ?? []),
    },
  };
}

/** Choosing an option only changes ?variant=, and every variant is already on the page. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (!formMethod && currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search) return false;
  return defaultShouldRevalidate;
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "Not found | Botanic Bites" }];
  const { siteUrl } = matches[0].loaderData;
  const { product, collection, draft } = loaderData;
  const { title, description, images } = loaderData.meta;
  const path = `/products/${product.handle}`;
  return [
    ...seo({ title, description, path, siteUrl, image: images[0], type: "product", noindex: draft }),
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.title,
        description,
        ...(images.length && { image: images }),
        brand: { "@type": "Brand", name: product.vendor },
        offers: product.variants.map((variant) => ({
          "@type": "Offer",
          url: absoluteUrl(siteUrl, product.variants.length > 1 ? `${path}?variant=${variant.id}` : path),
          priceCurrency: "ZAR",
          price: (variant.price_cents / 100).toFixed(2),
          availability: `https://schema.org/${variant.available_units > 0 ? "InStock" : "OutOfStock"}`,
          ...(variant.sku && { sku: variant.sku }),
        })),
      },
    },
    breadcrumbJsonLd(siteUrl, [
      { name: "Home", path: "/" },
      ...(collection ? [{ name: collection.title, path: `/collections/${collection.handle}` }] : []),
      { name: product.title, path },
    ]),
  ];
}

export const ErrorBoundary = StoreErrorBoundary;

export default function ProductPage({ loaderData }: Route.ComponentProps) {
  // Keyed so that quantity and gallery position start fresh on the next product.
  return <ProductView key={loaderData.product.handle} {...loaderData} />;
}

function ProductView({ product, draft, collection, guide, related }: Route.ComponentProps["loaderData"]) {
  const [params, setParams] = useSearchParams();
  const variant = pickVariant(product.variants, params);
  const cart = useAddToCart();
  const alertFormId = "stock-alert";
  const soldOut = variant.available_units === 0;
  const compareAt =
    variant.compare_at_price_cents && variant.compare_at_price_cents > variant.price_cents
      ? variant.compare_at_price_cents
      : null;

  return (
    <div className="container-page py-4 lg:py-10">
      {draft && <DraftBanner />}
      <Breadcrumbs
        trail={
          collection
            ? [{ to: `/collections/${collection.handle}`, label: collection.title }]
            : [{ to: "/collections/shop-all", label: "Shop" }]
        }
        current={product.title}
      />

      {/* The phone action bar sticks while this block is on screen. */}
      <div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-12">
          <ProductGallery images={product.images} title={product.title} variantId={variant.id} />

          <div className="grid content-start gap-5">
            <div>
              <h1 className="text-2xl font-medium sm:text-3xl">{product.title}</h1>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-2xl tabular-nums">
                <span className={compareAt ? "text-highlight font-bold" : "font-bold"}>
                  {formatMoney(variant.price_cents)}
                </span>
                {compareAt && (
                  <s className="text-muted-foreground text-lg">
                    <span className="sr-only">Was </span>
                    {formatMoney(compareAt)}
                  </s>
                )}
              </p>
            </div>

            <VariantPicker
              names={product.optionNames}
              variants={product.variants}
              selected={variant}
              onSelect={(next) => setParams({ variant: next.id }, { replace: true, preventScrollReset: true })}
            />

            <p role="status" className="text-warning font-bold empty:hidden">
              {!soldOut && variant.available_units <= LOW_STOCK ? `Only ${variant.available_units} left` : ""}
            </p>

            {soldOut ? (
              <StockAlertForm key={variant.id} id={alertFormId} variantId={variant.id} />
            ) : (
              <AddToCartForm key={variant.id} {...cart} variant={variant} />
            )}

            <Fulfilment />

            {product.descriptionHtml && (
              <div className="rich-text" dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
            )}

            {guide && (
              <p className="border-t pt-4">
                Care guide:{" "}
                <Link to={`/care-guides/${guide.handle}`} className="text-brand underline underline-offset-4">
                  {guide.title}
                </Link>
              </p>
            )}
          </div>
        </div>

        <MobileBuyBar {...cart} variant={variant} alertFormId={alertFormId} />
      </div>

      {related.length > 0 && (
        <section className="mt-14 lg:mt-20">
          <h2 className="mb-6 text-2xl font-medium">{collection ? `More in ${collection.title}` : "More to grow"}</h2>
          <ProductGrid products={related} eagerCount={0} />
        </section>
      )}
    </div>
  );
}

function Fulfilment() {
  const settings = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.settings;
  if (!settings) return null;
  return (
    <dl className="grid gap-3 border-y py-4 text-sm">
      {settings.dispatch_note && (
        <div>
          <dt className="font-bold">Delivery</dt>
          <dd className="text-muted-foreground">{settings.dispatch_note}</dd>
        </div>
      )}
      {settings.pickup_address && (
        <div>
          <dt className="font-bold">Collect from {settings.pickup_name || "us"}</dt>
          <dd className="text-muted-foreground">
            {settings.pickup_address}. {settings.pickup_hours}
          </dd>
        </div>
      )}
    </dl>
  );
}
