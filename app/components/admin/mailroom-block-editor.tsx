import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { ImageUpload } from "~/components/admin/image-upload";
import { Confirm } from "~/components/admin/mailroom-parts";
import { type PickerItem, ProductPicker } from "~/components/admin/product-picker";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { Textarea } from "~/components/ui/textarea";
import { BLOCK_LABELS, type Block, type BlockType, MAX_BLOCKS, MAX_PRODUCTS, newBlock } from "~/lib/email/blocks";

type Props = {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  products: PickerItem[];
  codes: string[];
};

export function BlockEditor({ blocks, onChange, products, codes }: Props) {
  const update = (index: number, block: Block) => onChange(blocks.map((b, i) => (i === index ? block : b)));
  const move = (from: number, to: number) => {
    const next = [...blocks];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };

  return (
    <div className="grid gap-3">
      {blocks.length === 0 && (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4">
          This email is empty. Add a heading to start.
        </p>
      )}
      <ol className="grid gap-3">
        {blocks.map((block, index) => {
          const name = `${BLOCK_LABELS[block.type]}, block ${index + 1}`;
          return (
            <li key={block.id} className="bg-card grid gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-1">
                <h3 className="mr-auto text-sm font-medium">{BLOCK_LABELS[block.type]}</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 md:size-9"
                  aria-label={`Move ${name} up`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 md:size-9"
                  aria-label={`Move ${name} down`}
                  disabled={index === blocks.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 md:size-9"
                  aria-label={`Duplicate ${name}`}
                  disabled={blocks.length >= MAX_BLOCKS}
                  onClick={() =>
                    onChange([
                      ...blocks.slice(0, index + 1),
                      { ...block, id: crypto.randomUUID() },
                      ...blocks.slice(index + 1),
                    ])
                  }
                >
                  <Copy aria-hidden />
                </Button>
                <Confirm
                  trigger={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 md:size-9"
                      aria-label={`Remove ${name}`}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  }
                  title={`Remove this ${BLOCK_LABELS[block.type].toLowerCase()} block?`}
                  description="Its content is removed from the email."
                  action="Remove block"
                  destructive
                  onConfirm={() => onChange(blocks.filter((b) => b.id !== block.id))}
                />
              </div>
              <Fields block={block} onChange={(next) => update(index, next)} products={products} codes={codes} />
            </li>
          );
        })}
      </ol>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="h-11" disabled={blocks.length >= MAX_BLOCKS}>
            <Plus aria-hidden />
            Add block
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-56">
          {(Object.keys(BLOCK_LABELS) as BlockType[]).map((type) => (
            <DropdownMenuItem key={type} className="min-h-11" onSelect={() => onChange([...blocks, newBlock(type)])}>
              {BLOCK_LABELS[type]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

type FieldsProps = Pick<Props, "products" | "codes"> & { block: Block; onChange: (block: Block) => void };

function Fields({ block, onChange, products, codes }: FieldsProps) {
  const id = useId();
  const text = (label: string, value: string, set: (value: string) => Block, placeholder?: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`${id}-${label}`}>{label}</Label>
      <Input
        id={`${id}-${label}`}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(set(event.target.value))}
      />
    </div>
  );

  switch (block.type) {
    case "heading":
      return text("Heading text", block.text, (value) => ({ ...block, text: value }));
    case "text":
      return (
        <div className="grid gap-1.5">
          <Label htmlFor={id}>Words</Label>
          <Textarea
            id={id}
            rows={5}
            value={block.text}
            aria-describedby={`${id}-hint`}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
          />
          <p id={`${id}-hint`} className="text-muted-foreground text-sm">
            Blank line for a new paragraph. **bold**, [link words](https://…) and {"{{first_name}}"} work.
          </p>
        </div>
      );
    case "image":
      return (
        <>
          <ImageUpload
            name={`image-${block.id}`}
            label="Photo"
            folder="campaigns"
            defaultValue={block.path}
            onChange={(path) => onChange({ ...block, path })}
          />
          {text("Describe the photo", block.alt, (value) => ({ ...block, alt: value }))}
          {text("Link when tapped (optional)", block.link, (value) => ({ ...block, link: value }), "/collections")}
        </>
      );
    case "button":
      return (
        <>
          {text("Button label", block.label, (value) => ({ ...block, label: value }), "Shop new plants")}
          {text("Button link", block.url, (value) => ({ ...block, url: value }), "/collections")}
          {!block.url.trim() && <p className="text-warning text-sm">This button has no link yet.</p>}
        </>
      );
    case "products":
      return (
        <>
          <ProductPicker
            items={products}
            value={block.productIds}
            reorder
            onChange={(ids) => onChange({ ...block, productIds: ids.slice(0, MAX_PRODUCTS) })}
          />
          <p className="text-muted-foreground text-sm">Up to {MAX_PRODUCTS}, shown two per row with current prices.</p>
        </>
      );
    case "discount":
      return (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor={id}>Code</Label>
            <NativeSelect
              id={id}
              value={block.code}
              onChange={(event) => onChange({ ...block, code: event.target.value })}
            >
              <NativeSelectOption value="">
                {codes.length ? "Choose a code" : "Create a code under Discounts first"}
              </NativeSelectOption>
              {[...new Set([...codes, ...(block.code ? [block.code] : [])])].map((code) => (
                <NativeSelectOption key={code} value={code}>
                  {code}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {text("Note under the code", block.note, (value) => ({ ...block, note: value }), "Ends Sunday.")}
        </>
      );
    case "divider":
      return <p className="text-muted-foreground text-sm">A thin line between sections.</p>;
  }
}
