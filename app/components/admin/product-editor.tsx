import { Copy, ExternalLink, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Link, type useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Spinner } from "~/components/ui/spinner";
import { slugify } from "~/lib/format";
import type { ProductDraft } from "~/lib/products.server";
import { ImageManager } from "./image-manager";
import { PageHeader } from "./page-header";
import { ChipInput } from "./product-chips";
import { ConfirmAction } from "./product-confirm";
import { useDraft, useUnsavedGuard } from "./product-draft";
import { CheckboxField, Section, SelectField, SwitchField } from "./product-fields";
import { ErrorSummary, SaveBar } from "./product-save-bar";
import { SeoFields } from "./product-seo";
import { RichTextEditor } from "./rich-text-editor";
import { StatusBadge } from "./status-badge";
import { emptyVariant, VariantEditor } from "./variant-editor";

type Props = {
  id: string | null;
  draft: ProductDraft;
  orderCount: number;
  liveHandle: string | null;
  collections: { id: string; title: string }[];
  productTypes: string[];
  guides: { handle: string; title: string }[];
  fetcher: ReturnType<typeof useFetcher<{ errors?: Record<string, string> }>>;
};

export function ProductEditor({ id, draft: initial, fetcher, ...lookups }: Props) {
  const { draft, setDraft, set, dirty } = useDraft(initial);
  const [handleEdited, setHandleEdited] = useState(Boolean(id));
  const typeList = useId();
  const busy = fetcher.state !== "idle";
  const blocker = useUnsavedGuard(dirty, busy);
  const errors = fetcher.data?.errors;
  const [options, setOptions] = useState(() =>
    initial.optionNames.map((name, position) => ({
      name,
      values: [...new Set(initial.variants.map((variant) => variant.optionValues[position]))],
    })),
  );

  const save = (status: ProductDraft["status"]) => {
    const product: ProductDraft = { ...draft, status, handle: draft.handle || slugify(draft.title) };
    fetcher.submit({ intent: "save", product: JSON.stringify(product) }, { method: "post" });
  };
  const run = (intent: string) => fetcher.submit({ intent }, { method: "post" });

  return (
    <>
      <PageHeader
        title={id ? initial.title : "Add product"}
        back={{ to: "/admin/products", label: "Products" }}
        actions={
          id && (
            <>
              <StatusBadge tone={initial.status === "active" ? "success" : "neutral"}>
                {initial.status === "active" ? "Active" : initial.status === "draft" ? "Draft" : "Archived"}
              </StatusBadge>
              {lookups.liveHandle && (
                <Button asChild variant="outline" size="sm">
                  <Link to={`/products/${lookups.liveHandle}`} target="_blank">
                    <ExternalLink aria-hidden />
                    View in shop
                  </Link>
                </Button>
              )}
            </>
          )
        }
      />
      <ErrorSummary errors={errors} />

      <form
        className="mt-4 grid items-start gap-4 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        onSubmit={(event) => {
          event.preventDefault();
          save(draft.status);
        }}
        noValidate
      >
        <div className="grid min-w-0 gap-4">
          <Section title="Photos and name">
            <ImageManager
              images={draft.images}
              onChange={(update) => setDraft((current) => ({ ...current, images: update(current.images) }))}
            />
            <FormField
              label="Name"
              name="title"
              required
              value={draft.title}
              error={errors?.title}
              enterKeyHint="next"
              autoCapitalize="sentences"
              onChange={(event) => {
                const title = event.target.value;
                setDraft((current) => ({
                  ...current,
                  title,
                  handle: handleEdited ? current.handle : slugify(title),
                }));
              }}
            />
          </Section>

          <Section title="Price and stock">
            <VariantEditor
              options={options}
              variants={draft.variants}
              saved={initial.variants}
              errors={errors}
              onChange={(next, variants) => {
                setOptions(next);
                setDraft((current) => ({
                  ...current,
                  variants: variants.length ? variants : [emptyVariant()],
                  optionNames: next.filter((option) => option.values.length).map((option) => option.name),
                }));
              }}
            />
          </Section>

          <Section title="Description">
            <RichTextEditor
              name="description"
              label="About this product"
              defaultValue={initial.descriptionHtml}
              onChange={(html) => set("descriptionHtml", html)}
            />
          </Section>
        </div>

        <div className="grid min-w-0 gap-4">
          <Section title="Organisation">
            <SelectField label="Status" value={draft.status} onChange={(v) => set("status", v as ProductDraft["status"])}>
              <option value="draft">Draft, hidden from the shop</option>
              <option value="active">Active, visible in the shop</option>
              <option value="archived">Archived</option>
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
              {lookups.productTypes.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
            <ChipInput label="Tags" values={draft.tags} onChange={(tags) => set("tags", tags)} />
            <fieldset>
              <Label asChild>
                <legend className="mb-1">Collections</legend>
              </Label>
              {lookups.collections.length === 0 && (
                <p className="text-muted-foreground text-sm">
                  No collections yet.{" "}
                  <Link to="/admin/collections/new" className="text-brand underline">
                    Add one
                  </Link>
                </p>
              )}
              <div className="max-h-64 overflow-y-auto">
                {lookups.collections.map((collection) => (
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
              <option value="">No care guide</option>
              {lookups.guides.map((guide) => (
                <option key={guide.handle} value={guide.handle}>
                  {guide.title}
                </option>
              ))}
            </SelectField>
          </Section>

          <SeoFields
            prefix="/products/"
            title={draft.title}
            handle={draft.handle}
            seoTitle={draft.seoTitle}
            seoDescription={draft.seoDescription}
            fallbackDescription={draft.descriptionHtml}
            errors={errors}
            onHandle={(handle) => {
              setHandleEdited(true);
              set("handle", handle);
            }}
            onSeoTitle={(v) => set("seoTitle", v)}
            onSeoDescription={(v) => set("seoDescription", v)}
          />

          {id && (
            <Section title="More actions">
              <Button type="button" variant="outline" disabled={busy || dirty} onClick={() => run("duplicate")}>
                <Copy aria-hidden />
                Duplicate product
              </Button>
              {dirty && <p className="text-muted-foreground text-sm">Save your changes before duplicating.</p>}
              {initial.status !== "archived" && (
                <ConfirmAction
                  trigger={
                    <Button type="button" variant="outline" disabled={busy || dirty}>
                      Archive product
                    </Button>
                  }
                  title="Archive this product?"
                  description="It leaves the shop but keeps its stock and order history. You can make it active again."
                  action="Archive product"
                  onConfirm={() => run("archive")}
                />
              )}
              <ConfirmAction
                trigger={
                  <Button type="button" variant="ghost" className="text-destructive" disabled={busy}>
                    <Trash2 aria-hidden />
                    Delete product
                  </Button>
                }
                title="Delete this product for good?"
                description={
                  lookups.orderCount > 0
                    ? "This product appears on past orders. Archiving it is usually better, because deleting removes its stock history and can't be undone."
                    : "This removes the product, its stock and its history. It can't be undone."
                }
                action="Delete product"
                onConfirm={() => run("delete")}
              />
            </Section>
          )}
        </div>
        {/* Lets the keyboard's enter key save from any single-line field. */}
        <button type="submit" hidden aria-hidden />
      </form>

      <SaveBar dirty={dirty} blocker={blocker}>
        {busy && <Spinner />}
        {id ? (
          <>
            {draft.status === "draft" && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => save("active")}>
                Publish
              </Button>
            )}
            <Button type="button" disabled={busy || !dirty} onClick={() => save(draft.status)}>
              Save product
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" disabled={busy} onClick={() => save("draft")}>
              Save draft
            </Button>
            <Button type="button" disabled={busy} onClick={() => save("active")}>
              Publish product
            </Button>
          </>
        )}
      </SaveBar>
    </>
  );
}
