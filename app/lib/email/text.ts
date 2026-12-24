/** Placeholder filling and the small amount of markup that email copy may use. */

export type Variables = Record<string, string>;

/**
 * Replaces {{name}} placeholders. An empty value takes its comma or space with
 * it, so "Thanks, {{first_name}}." reads "Thanks." rather than "Thanks, .".
 */
export function fillVariables(template: string, variables: Variables): string {
  let emptied = false;
  const filled = template.replace(
    /(,?[ \t]*)\{\{\s*([\w.]+)\s*\}\}/g,
    (_match, lead: string, name: string, offset: number) => {
      const value = Object.hasOwn(variables, name) ? variables[name] : "";
      if (value) return lead + value;
      if (offset === 0) emptied = true;
      return "";
    },
  );
  if (!emptied) return filled;
  // The text started with the empty placeholder: drop what was left hanging.
  const trimmed = filled.replace(/^[\s,.:;!-]+/, "");
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Names are typed by the public, so anything that could become markup or a link is removed. */
export function cleanName(name: string | null | undefined): string {
  return (name ?? "")
    .replace(/(https?:\/\/|www\.)\S*/gi, "")
    .replace(/[[\](){}<>*%\r\n\t]/g, "")
    .trim()
    .slice(0, 40);
}

/** Shows text typed by the public as typed: "[label](url)" would otherwise become a disguised link. */
export function asTyped(text: string): string {
  return text.replaceAll("](", "] (");
}

/** Turns what someone typed into a safe absolute link, or null when it can't be one. */
export function resolveUrl(value: string, siteUrl: string): string | null {
  const url = value.trim();
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return `${siteUrl}${url}`;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) return url;
  // "botanicbites.co.za/collections" is what people paste; other schemes are refused.
  return /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(url) ? `https://${url}` : null;
}

export type Inline =
  { type: "text"; text: string } | { type: "bold"; children: Inline[] } | { type: "link"; href: string; text: string };

const MARKUP = /\*\*([^\n]+?)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** Understands **bold** and [label](url). Everything else stays as typed. */
export function parseInline(source: string, siteUrl: string): Inline[] {
  const parts: Inline[] = [];
  let last = 0;
  for (const match of source.matchAll(MARKUP)) {
    if (match.index > last) parts.push({ type: "text", text: source.slice(last, match.index) });
    const [whole, bold, label, target] = match;
    if (bold !== undefined) parts.push({ type: "bold", children: parseInline(bold, siteUrl) });
    else {
      const href = resolveUrl(target, siteUrl);
      parts.push(href ? { type: "link", href, text: label } : { type: "text", text: label });
    }
    last = match.index + whole.length;
  }
  if (last < source.length) parts.push({ type: "text", text: source.slice(last) });
  return parts;
}

export function paragraphs(source: string): string[] {
  return source
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function inlineToText(parts: Inline[]): string {
  return parts
    .map((part) => {
      if (part.type === "text") return part.text;
      if (part.type === "bold") return inlineToText(part.children);
      return part.text === part.href ? part.href : `${part.text} (${part.href})`;
    })
    .join("");
}
