import { data, redirect } from "react-router";
import { DraftBanner } from "~/components/store/draft-banner";
import { publicImageUrl } from "~/components/store/media.server";
import { StoreErrorBoundary } from "~/components/store/not-found-view";
import { StoredImage } from "~/components/stored-image";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { formatDate } from "~/lib/format";
import { htmlToText } from "~/lib/sanitize";
import { seo, truncate } from "~/lib/seo";
import { must } from "~/lib/supabase.server";
import type { Route } from "./+types/page";

/** Serves /pages/:handle and /policies/:handle. */
export async function loader({ context, params, url }: Route.LoaderArgs) {
  if (url.pathname.startsWith("/pages/")) {
    if (params.handle === "care-guides") throw redirect("/care-guides", 301);
    if (params.handle === "refund-policy") throw redirect("/policies/refund-policy", 301);
  }
  const kind = url.pathname.startsWith("/policies/") ? "policy" : "page";
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const rows = must(await db.from("pages").select("*").in("kind", ["page", "policy"]).eq("handle", params.handle));
  const page = rows.find((row) => row.kind === kind);
  if (!page) {
    // Shopify let some documents live under both prefixes, so follow it to the other one.
    const other = rows[0];
    if (other) throw redirect(`/${other.kind === "policy" ? "policies" : "pages"}/${other.handle}`, 301);
    throw data(null, { status: 404 });
  }
  return {
    path: `/${kind === "policy" ? "policies" : "pages"}/${page.handle}`,
    kind: page.kind,
    title: page.title,
    bodyHtml: page.body_html,
    imagePath: page.image_path,
    updatedAt: page.updated_at,
    draft: !page.is_published || new Date(page.published_at) > new Date(),
    meta: {
      title: page.seo_title || page.title,
      description: page.seo_description || truncate(page.excerpt || htmlToText(page.body_html)) || page.title,
      image: publicImageUrl(env, page.image_path),
    },
  };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "Not found | Botanic Bites" }];
  return seo({
    ...loaderData.meta,
    path: loaderData.path,
    siteUrl: matches[0].loaderData.siteUrl,
    noindex: loaderData.draft,
  });
}

export const ErrorBoundary = StoreErrorBoundary;

export default function Page({ loaderData }: Route.ComponentProps) {
  const { kind, title, bodyHtml, imagePath, updatedAt, draft } = loaderData;
  return (
    <article className="container-page max-w-3xl py-8 lg:py-12">
      {draft && <DraftBanner />}
      <h1 className="text-3xl font-medium lg:text-4xl">{title}</h1>
      {kind === "policy" && <p className="text-muted-foreground mt-2 text-sm">Last updated {formatDate(updatedAt)}</p>}
      {imagePath && (
        <StoredImage
          path={imagePath}
          alt=""
          sizes="(min-width: 48rem) 46rem, 100vw"
          priority
          className="mt-6 aspect-[4/3] w-full rounded-lg"
        />
      )}
      <div className="rich-text mt-6" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
    </article>
  );
}
