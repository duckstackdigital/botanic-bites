import { z } from "zod";

/** Content of a campaign email. Shared by the editor, the server and the database column. */

/** The longest text each kind of field takes. The editor stops people there, so what they typed can be saved. */
export const MAX_SHORT = 200;
export const MAX_TEXT = 5000;
export const MAX_URL = 2000;

const id = z.string().min(1).max(64);
const short = z.string().max(MAX_SHORT);
const url = z.string().max(MAX_URL);

export const MAX_PRODUCTS = 6;
export const MAX_BLOCKS = 40;

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("heading"), text: short }),
  z.object({ id, type: z.literal("text"), text: z.string().max(MAX_TEXT) }),
  z.object({ id, type: z.literal("image"), path: url, alt: short, link: url }),
  z.object({ id, type: z.literal("button"), label: short, url }),
  z.object({ id, type: z.literal("products"), productIds: z.array(z.uuid()).max(MAX_PRODUCTS) }),
  z.object({ id, type: z.literal("discount"), code: z.string().max(40), note: short }),
  z.object({ id, type: z.literal("divider") }),
]);

export const blocksSchema = z.array(blockSchema).max(MAX_BLOCKS);

export const audienceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("all") }),
  z.object({ type: z.literal("customers") }),
  z.object({ type: z.literal("never_ordered") }),
  z.object({ type: z.literal("tag"), tag: z.string().max(60) }),
]);

/** Everything the editor changes. Drafts may be incomplete; see draftProblems. */
export const draftSchema = z.object({
  name: z.string().max(120),
  subject: short,
  preheader: short,
  audience: audienceSchema,
  blocks: blocksSchema,
});

export type Block = z.infer<typeof blockSchema>;
export type BlockType = Block["type"];
export type Audience = z.infer<typeof audienceSchema>;
export type CampaignDraft = z.infer<typeof draftSchema>;

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: "Heading",
  text: "Text",
  image: "Image",
  button: "Button",
  products: "Products",
  discount: "Discount code",
  divider: "Divider",
};

export function newBlock(type: BlockType, id: string = crypto.randomUUID()): Block {
  switch (type) {
    case "heading":
    case "text":
      return { id, type, text: "" };
    case "image":
      return { id, type, path: "", alt: "", link: "" };
    case "button":
      return { id, type, label: "", url: "" };
    case "products":
      return { id, type, productIds: [] };
    case "discount":
      return { id, type, code: "", note: "" };
    case "divider":
      return { id, type };
  }
}

/** Reads the jsonb columns, falling back to an empty value if a row was edited by hand. */
export function readBlocks(value: unknown): Block[] {
  const result = blocksSchema.safeParse(value);
  return result.success ? result.data : [];
}

export function readAudience(value: unknown): Audience {
  const result = audienceSchema.safeParse(value);
  return result.success ? result.data : { type: "all" };
}

/** What still has to be fixed before a campaign can be scheduled or sent. */
export function draftProblems(draft: CampaignDraft): string[] {
  const problems: string[] = [];
  if (!draft.subject.trim()) problems.push("Add a subject line.");
  if (draft.audience.type === "tag" && !draft.audience.tag) problems.push("Choose a tag for the audience.");
  if (draft.blocks.every((block) => block.type === "divider")) problems.push("Add some content.");
  draft.blocks.forEach((block, index) => {
    const at = `Block ${index + 1} (${BLOCK_LABELS[block.type].toLowerCase()})`;
    if ((block.type === "heading" || block.type === "text") && !block.text.trim()) problems.push(`${at} is empty.`);
    if (block.type === "image" && !block.path) problems.push(`${at} has no photo.`);
    if (block.type === "button" && !block.label.trim()) problems.push(`${at} needs a label.`);
    if (block.type === "button" && !block.url.trim()) problems.push(`${at} needs a link.`);
    if (block.type === "products" && block.productIds.length === 0) problems.push(`${at} has no products.`);
    if (block.type === "discount" && !block.code.trim()) problems.push(`${at} needs a code.`);
  });
  return problems;
}
