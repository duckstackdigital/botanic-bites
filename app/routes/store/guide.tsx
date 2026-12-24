import { data } from "react-router";
import { Breadcrumbs } from "~/components/store/breadcrumbs";
import { allCards, publishedCollections } from "~/components/store/catalog.server";
import { DraftBanner } from "~/components/store/draft-banner";
import { isAllCollection, mentions } from "~/components/store/matching";
import { publicImageUrl } from "~/components/store/media.server";
import { StoreErrorBoundary } from "~/components/store/not-found-view";
import { ProductGrid } from "~/components/store/product-card";
import { StoredImage } from "~/components/stored-image";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { htmlToText } from "~/lib/sanitize";
import { absoluteUrl, breadcrumbJsonLd, seo, truncate } from "~/lib/seo";
import type { Route } from "./+types/guide";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const [found, collections, products] = await Promise.all([
    db.from("pages").select("*").eq("kind", "guide").eq("handle", params.handle).maybeSingle(),
    publishedCollections(db),
    allCards(db),
  ]);
  if (found.error) throw new Error(found.error.message);
  const guide = found.data;
  if (!guide) throw data(null, { status: 404 });

  const subject = `${guide.title} ${guide.handle}`;
  const matched = collections
    .filter((collection) => !isAllCollection(collection.handle) && mentions(subject, collection.title))
    .map((collection) => collection.handle);
  const related = products
    .filter((product) => product.collection_handles.some((handle) => matched.includes(handle)))
    .slice(0, 4);

  return {
    guide: {
      handle: guide.handle,
      title: guide.title,
      excerpt: guide.excerpt,
      bodyHtml: guide.body_html,
      imagePath: guide.image_path,
      publishedAt: guide.published_at,
      updatedAt: guide.updated_at,
    },
    draft: !guide.is_published || new Date(guide.published_at) > new Date(),
    related,
    meta: {
      title: guide.seo_title || guide.title,
      description: guide.seo_description || truncate(guide.excerpt || htmlToText(guide.body_html)),
      image: publicImageUrl(env, guide.image_path),
    },
  };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "Not found | Botanic Bites" }];
  const { siteUrl } = matches[0].loaderData;
  const { guide, draft } = loaderData;
  const path = `/care-guides/${guide.handle}`;
  return [
    ...seo({ ...loaderData.meta, path, siteUrl, type: "article", noindex: draft }),
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: guide.title,
        description: loaderData.meta.description,
        ...(loaderData.meta.image && { image: loaderData.meta.image }),
        datePublished: guide.publishedAt,
        dateModified: guide.updatedAt,
        mainEntityOfPage: absoluteUrl(siteUrl, path),
        author: { "@type": "Organization", name: "Botanic Bites" },
        publisher: { "@type": "Organization", name: "Botanic Bites" },
      },
    },
    breadcrumbJsonLd(siteUrl, [
      { name: "Home", path: "/" },
      { name: "Care guides", path: "/care-guides" },
      { name: guide.title, path },
    ]),
  ];
}

export const ErrorBoundary = StoreErrorBoundary;

export default function Guide({ loaderData }: Route.ComponentProps) {
  const { guide, draft, related } = loaderData;
  return (
    <div className="container-page py-6 lg:py-10">
      <article className="mx-auto max-w-2xl">
        {draft && <DraftBanner />}
        <Breadcrumbs trail={[{ to: "/care-guides", label: "Care guides" }]} current={guide.title} />
        <h1 className="text-3xl font-medium lg:text-4xl">{guide.title}</h1>
        <p className="text-muted-foreground mt-2 text-sm">Updated {formatDate(guide.updatedAt)}</p>
        {guide.imagePath && (
          <StoredImage
            path={guide.imagePath}
            alt=""
            sizes="(min-width: 48rem) 42rem, 100vw"
            priority
            className="mt-6 aspect-[4/3] w-full rounded-lg"
          />
        )}
        <div className="rich-text mt-6 text-lg" dangerouslySetInnerHTML={{ __html: guide.bodyHtml }} />
      </article>
      {related.length > 0 && (
        <section className="mt-14 border-t pt-8">
          <h2 className="mb-6 text-2xl font-medium">Plants this guide covers</h2>
          <ProductGrid products={related} eagerCount={0} />
        </section>
      )}
    </div>
  );
}
