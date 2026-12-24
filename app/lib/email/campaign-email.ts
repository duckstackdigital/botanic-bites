import type { Block, CampaignDraft } from "./blocks";
import type { EmailModel, ProductTile, Section } from "./model";
import { fillVariables, resolveUrl } from "./text";

type Options = {
  siteUrl: string;
  /** Live details for the product blocks, keyed by product id. */
  products: Map<string, ProductTile>;
  imageUrl: (path: string) => string;
  /** A name, or a marker that is swapped for each recipient. Empty when unknown. */
  firstName: string;
};

export function buildCampaignEmail(draft: CampaignDraft, options: Options): { subject: string; model: EmailModel } {
  const fill = (text: string) => fillVariables(text, { first_name: options.firstName });
  return {
    subject: fill(draft.subject).replace(/[\r\n]+/g, " "),
    model: {
      preview: fill(draft.preheader),
      sections: draft.blocks.flatMap((block) => toSection(block, options, fill)),
      reason: "You are getting this because you subscribed to our emails.",
    },
  };
}

/** Unfinished blocks are left out, so a half-written draft still previews. */
function toSection(block: Block, options: Options, fill: (text: string) => string): Section[] {
  switch (block.type) {
    case "heading":
    case "text":
      return block.text.trim() ? [{ type: block.type, text: fill(block.text) }] : [];
    case "image": {
      if (!block.path) return [];
      const href = resolveUrl(block.link, options.siteUrl) ?? undefined;
      return [{ type: "image", src: options.imageUrl(block.path), alt: fill(block.alt), href }];
    }
    case "button": {
      const href = resolveUrl(block.url, options.siteUrl);
      return block.label.trim() && href ? [{ type: "button", label: fill(block.label), href }] : [];
    }
    case "products": {
      const products = block.productIds.flatMap((id) => options.products.get(id) ?? []);
      return products.length ? [{ type: "products", products }] : [];
    }
    case "discount":
      return block.code.trim() ? [{ type: "code", code: block.code.trim(), note: fill(block.note) }] : [];
    case "divider":
      return [{ type: "divider" }];
  }
}

export const NAME_MARKER = "%%FIRST_NAME%%";
export const TOKEN_MARKER = "%%TOKEN%%";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Fills the markers in an email that was rendered once for everyone. */
export function personalise(content: string, values: { firstName: string; token: string }, isHtml: boolean): string {
  const name = isHtml ? escapeHtml(values.firstName) : values.firstName;
  return content.replaceAll(TOKEN_MARKER, values.token).replaceAll(NAME_MARKER, () => name);
}
