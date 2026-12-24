import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EmailLayout } from "./layout";
import type { EmailModel, RenderContext, Section } from "./model";
import { inlineToText, paragraphs, parseInline } from "./text";

const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

export type RenderedEmail = { html: string; text: string };

/**
 * React's static renderer is used rather than react-email's `render`, which
 * would pull a code formatter and an HTML parser into the Worker.
 */
export function renderEmail(model: EmailModel, context: RenderContext): RenderedEmail {
  const markup = renderToStaticMarkup(createElement(EmailLayout, { model, context }))
    // React 19 adds preload hints for images, which mean nothing in an inbox.
    .replace(/<link rel="preload"[^>]*>/g, "");
  return { html: DOCTYPE + markup, text: renderText(model, context) };
}

export function renderText(model: EmailModel, { siteUrl, store, unsubscribeUrl }: RenderContext): string {
  const plain = (text: string) =>
    paragraphs(text)
      .map((part) =>
        part
          .split("\n")
          .map((line) => inlineToText(parseInline(line, siteUrl)))
          .join("\n"),
      )
      .join("\n\n");

  const write = (section: Section): string => {
    switch (section.type) {
      case "heading":
        return section.text;
      case "text":
        return plain(section.text);
      case "image":
        return [section.alt, section.href].filter(Boolean).join(": ");
      case "button":
        return `${section.label}: ${section.href}`;
      case "products":
        return section.products
          .map((p) => `${p.title}, ${p.price}${p.wasPrice ? ` (was ${p.wasPrice})` : ""}\n${p.url}`)
          .join("\n\n");
      case "items":
        return section.items.map((i) => `${i.title} (${i.detail}): ${i.price}`).join("\n");
      case "totals":
        return [...section.rows, section.total].map(([label, value]) => `${label}: ${value}`).join("\n");
      case "details":
        return `${section.title}\n${plain(section.lines.join("\n"))}`;
      case "code":
        return [`Code: ${section.code}`, section.note].filter(Boolean).join("\n");
      case "divider":
        return "---";
    }
  };

  const footer = [
    model.reason,
    [store.storeName, store.pickupAddress].filter(Boolean).join(", "),
    store.supportEmail,
    unsubscribeUrl && `Unsubscribe: ${unsubscribeUrl}`,
  ];
  return `${model.sections.map(write).filter(Boolean).join("\n\n")}\n\n--\n${footer.filter(Boolean).join("\n")}\n`;
}
