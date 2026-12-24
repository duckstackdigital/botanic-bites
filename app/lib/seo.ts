import type { MetaDescriptor } from "react-router";

const SITE_NAME = "Botanic Bites";

type Input = {
  title: string;
  description: string;
  /** Path of the canonical page, starting with "/". */
  path: string;
  siteUrl: string;
  image?: string | null;
  type?: "website" | "article" | "product";
  noindex?: boolean;
};

export function absoluteUrl(siteUrl: string, path: string): string {
  return /^https?:\/\//.test(path) ? path : `${siteUrl.replace(/\/$/, "")}${path}`;
}

/** Shortens plain text to a search-result sized description, breaking between words. */
export function truncate(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : cut.length).replace(/[,.;:]$/, "")}…`;
}

/** Titles from Shopify already end in the shop's name, so it is taken off before it goes on again. */
export function pageTitle(title: string): string {
  return `${title.replace(new RegExp(`\\s*[-–—|]\\s*${SITE_NAME}\\s*$`, "i"), "")} | ${SITE_NAME}`;
}

export function seo({ title, description, path, siteUrl, image, type = "website", noindex }: Input): MetaDescriptor[] {
  const fullTitle = pageTitle(title);
  const url = absoluteUrl(siteUrl, path);
  const picture = absoluteUrl(siteUrl, image || "/brand/hero-sm.webp");
  return [
    { title: fullTitle },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:type", content: type },
    { property: "og:image", content: picture },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: picture },
    ...(noindex ? [{ name: "robots", content: "noindex" }] : []),
  ];
}

export function breadcrumbJsonLd(siteUrl: string, trail: { name: string; path: string }[]): MetaDescriptor {
  return {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: trail.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(siteUrl, item.path),
      })),
    },
  };
}
