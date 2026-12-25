import { useId } from "react";
import { Link } from "react-router";
import { DropdownOption } from "~/components/dropdown";
import { FormField } from "~/components/form-field";
import { Label } from "~/components/ui/label";
import type { ProductDraft } from "~/lib/products.server";
import { CheckboxField, Section, SelectField, SwitchField } from "./editor-fields";
import { ChipInput } from "./product-chips";

export type ProductLookups = {
  collections: { id: string; title: string }[];
  productTypes: string[];
  guides: { handle: string; title: string }[];
};

type Props = ProductLookups & {
  draft: ProductDraft;
  set: <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => void;
};

/** Where a product sits in the shop: status, type, tags, collections and care guide. */
export function ProductOrganisation({ draft, set, collections, productTypes, guides }: Props) {
  const typeList = useId();
  return (
    <Section title="Organisation">
      <SelectField label="Status" value={draft.status} onChange={(v) => set("status", v as ProductDraft["status"])}>
        <DropdownOption value="draft">Draft, hidden from the shop</DropdownOption>
        <DropdownOption value="active">Active, visible in the shop</DropdownOption>
        <DropdownOption value="unlisted">Unlisted, only with the link</DropdownOption>
        <DropdownOption value="archived">Archived</DropdownOption>
      </SelectField>
      <FormField
        label="Product type"
        name="productType"
        list={typeList}
        placeholder="Venus flytrap"
        value={draft.productType}
        onChange={(event) => set("productType", event.target.value)}
      />
      <datalist id={typeList}>
        {productTypes.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
      <ChipInput label="Tags" values={draft.tags} onChange={(tags) => set("tags", tags)} />
      <fieldset>
        <Label asChild>
          <legend className="mb-1">Collections</legend>
        </Label>
        {collections.length === 0 && (
          <p className="text-muted-foreground text-sm">
            No collections yet.{" "}
            <Link to="/admin/collections/new" className="text-brand underline">
              Add one
            </Link>
          </p>
        )}
        <div className="max-h-64 overflow-y-auto">
          {collections.map((collection) => (
            <CheckboxField
              key={collection.id}
              label={collection.title}
              checked={draft.collectionIds.includes(collection.id)}
              onChange={(checked) =>
                set(
                  "collectionIds",
                  checked
                    ? [...draft.collectionIds, collection.id]
                    : draft.collectionIds.filter((value) => value !== collection.id),
                )
              }
            />
          ))}
        </div>
      </fieldset>
      <SwitchField
        label="Featured"
        hint="Shown on the home page"
        checked={draft.isFeatured}
        onChange={(checked) => set("isFeatured", checked)}
      />
      <SelectField label="Care guide" value={draft.careGuide} onChange={(v) => set("careGuide", v)}>
        <DropdownOption value="">No care guide</DropdownOption>
        {guides.map((guide) => (
          <DropdownOption key={guide.handle} value={guide.handle}>
            {guide.title}
          </DropdownOption>
        ))}
      </SelectField>
    </Section>
  );
}
