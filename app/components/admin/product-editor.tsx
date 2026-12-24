import { useState } from "react";
import type { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { pluralise, slugify } from "~/lib/format";
import type { ProductDraft } from "~/lib/products.server";
import { Section } from "./editor-fields";
import { HeaderStatus, LiveNotice } from "./editor-header";
import { useDraft, useUnsavedGuard } from "./editor-state";
import { ImageManager } from "./image-manager";
import { PageHeader } from "./page-header";
import { ProductActions } from "./product-actions";
import { type ProductLookups, ProductOrganisation } from "./product-organisation";
import { ProductSaveActions } from "./product-save-actions";
import { SeoFields } from "./product-seo";
import { isPublished, statusLabel } from "./product-status";
import { RichTextEditor } from "./rich-text-editor";
import { ErrorSummary, SaveBar } from "./save-bar";
import { StatusBadge } from "./status-badge";
import { emptyVariant, VariantEditor } from "./variant-editor";

type Props = ProductLookups & {
  id: string | null;
  draft: ProductDraft;
  orderCount: number;
  liveHandle: string | null;
  /** The last save worked. */
  saved: boolean;
  fetcher: ReturnType<typeof useFetcher<{ errors?: Record<string, string> }>>;
};

export function ProductEditor({ id, draft: initial, fetcher, saved, ...lookups }: Props) {
  const { draft, setDraft, set, dirty } = useDraft(initial);
  const [handleEdited, setHandleEdited] = useState(Boolean(id));
  const [uploading, setUploading] = useState(0);
  const busy = fetcher.state !== "idle";
  const blocker = useUnsavedGuard(dirty || uploading > 0, busy);
  const errors = fetcher.data?.errors;
  const liveUrl = lookups.liveHandle ? `/products/${lookups.liveHandle}` : null;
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
        description={
          id && (
            <HeaderStatus to={liveUrl}>
              <StatusBadge tone={initial.status === "active" ? "success" : "neutral"}>
                {statusLabel(initial.status)}
              </StatusBadge>
            </HeaderStatus>
          )
        }
      />
      <ErrorSummary errors={errors} />

      <form
        className="mt-4 grid grid-cols-1 items-start gap-4 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        // Saving is only ever a deliberate tap: the keyboard's enter key must not save a half-typed product.
        onSubmit={(event) => event.preventDefault()}
        noValidate
      >
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Section title="Photos and name">
            <ImageManager
              images={draft.images}
              onChange={(update) => setDraft((current) => ({ ...current, images: update(current.images) }))}
              onUploading={setUploading}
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

        <div className="grid min-w-0 grid-cols-1 gap-4">
          <ProductOrganisation draft={draft} set={set} {...lookups} />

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
            <ProductActions
              busy={busy}
              dirty={dirty}
              archived={initial.status === "archived"}
              orderCount={lookups.orderCount}
              onRun={run}
            />
          )}
        </div>
      </form>

      <SaveBar
        dirty={dirty}
        busy={busy}
        saved={saved}
        savedText={liveUrl ? <LiveNotice to={liveUrl} unlisted={draft.status === "unlisted"} /> : "Saved"}
        problems={Object.keys(errors ?? {}).length}
        waiting={uploading ? `Waiting for ${pluralise(uploading, "photo")}` : undefined}
        blocker={blocker}
      >
        <ProductSaveActions
          isNew={!id}
          status={draft.status}
          wasPublished={isPublished(initial.status)}
          hasPhotos={draft.images.length > 0}
          dirty={dirty}
          disabled={busy || uploading > 0}
          onSave={save}
        />
      </SaveBar>
    </>
  );
}
