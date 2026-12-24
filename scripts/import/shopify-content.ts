/** Reads care guides and policies out of the old shop's feed and pages. Pure. */
import { cleanHtml, htmlToText } from "~/lib/sanitize";

export type ContentPage = {
  kind: "guide" | "page" | "policy";
  handle: string;
  title: string;
  excerpt: string;
  bodyHtml: string;
  publishedAt: string | null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name: string) => {
    if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()] ?? match;
    const hex = name[1]?.toLowerCase() === "x";
    return String.fromCodePoint(Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10));
  });
}

/** Text of an XML element, whether it is wrapped in CDATA or escaped. */
function element(xml: string, name: string): string {
  const inner = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)?.[1]?.trim() ?? "";
  const cdata = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(inner);
  return cdata ? (cdata[1] ?? "") : decodeEntities(inner);
}

export function parseAtom(xml: string): ContentPage[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry = ""]) => {
    const href = /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(entry)?.[1] ?? "";
    const handle = href.split("?")[0]?.split("/").filter(Boolean).pop() ?? "";
    if (!handle) return [];
    const summary = element(entry, "summary").replace(/<a[^>]*class="read-more"[\s\S]*?<\/a>/g, "");
    return {
      kind: "guide" as const,
      handle,
      title: element(entry, "title"),
      excerpt: decodeEntities(htmlToText(summary)),
      bodyHtml: element(entry, "content"),
      publishedAt: element(entry, "published") || null,
    };
  });
}

/** Contents of the first <div> carrying `className`, allowing for nested divs. */
export function divContents(html: string, className: string): string | null {
  const open = new RegExp(`<div[^>]*class="(?:[^"]*\\s)?${className}(?:\\s[^"]*)?"[^>]*>`).exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const tags = /<div\b|<\/div\s*>/g;
  tags.lastIndex = start;
  let depth = 1;
  for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
    depth += tag[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, tag.index);
  }
  return null;
}

export function parsePolicy(html: string, handle: string): ContentPage | null {
  const body = divContents(html, "shopify-policy__body") ?? divContents(html, "shopify-policy__container");
  if (!body) return null;
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(divContents(html, "shopify-policy__title") ?? html)?.[1] ?? "";
  const fallback = handle.replace(/-/g, " ").replace(/^./, (first) => first.toUpperCase());
  const title = decodeEntities(htmlToText(heading)) || fallback;
  return { kind: "policy", handle, title, excerpt: "", bodyHtml: body, publishedAt: null };
}

/** Cleans imported HTML and points links at the new site's addresses. */
export function prepareBody(html: string, origin: string): string {
  const domain = new URL(origin).hostname.replace(/^www\./, "").replace(/\./g, "\\.");
  const oldSite = new RegExp(`^(?:https?:)?//(?:www\\.)?${domain}(?=[/?#]|$)`, "i");
  return cleanHtml(html).replace(/(<a\b[^>]*?\shref=")([^"]*)"/g, (_match, start: string, href: string) => {
    let link = href.replace(oldSite, "") || "/";
    if (link.startsWith("/")) link = link.replace(/^\/blogs\/news(?=[/?#]|$)/, "/care-guides");
    return `${start}${link}"`;
  });
}
