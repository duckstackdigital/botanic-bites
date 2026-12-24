import { ExternalLink, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, type useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { slugify } from "~/lib/format";
import { ImageUpload } from "./image-upload";
import { PageHeader } from "./page-header";
import { ConfirmAction } from "./product-confirm";
import { useDraft, useUnsavedGuard } from "./product-draft";
import { Section, SwitchField } from "./product-fields";
import { type PickerItem, ProductPicker } from "./product-picker";
import { ErrorSummary, SaveBar } from "./product-save-bar";
import { SeoFields } from "./product-seo";
import { RichTextEditor } from "./rich-text-editor";

export type CollectionDraft = {
  title: string;
  handle: string;
  descriptionHtml: string;
  imagePath: string;
  isPublished: boolean;
  position: string;
  seoTitle: string;
  seoDescription: string;
  productIds: string[];
};

type Props = {
  id: string | null;
  draft: CollectionDraft;
  liveHandle: string | null;
  products: PickerItem[];
  fetcher: ReturnType<typeof useFetcher<{ errors?: Record<string, string> }>>;
};

export function CollectionEditor({ id, draft: initial, liveHandle, products, fetcher }: Props) {
  const { draft, setDraft, set, dirty } = useDraft(initial);
  const [handleEdited, setHandleEdited] = useState(Boolean(id));
  const busy = fetcher.state !== "idle";
  const blocker = useUnsavedGuard(dirty, busy);
  const errors = fetcher.data?.errors;
  const save = () => fetcher.submit({ collection: JSON.stringify(draft) }, { method: "post" });

  return (
    <>
      <PageHeader
        title={id ? initial.title : "Add collection"}
        back={{ to: "/admin/collections", label: "Collections" }}
        actions={
          liveHandle && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/collections/${liveHandle}`} target="_blank">
                <ExternalLink aria-hidden />
                View in shop
              </Link>
            </Button>
          )
        }
      />
      <ErrorSummary errors={errors} />
      <form
        className="mt-4 grid items-start gap-4 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="grid min-w-0 gap-4">
          <Section title="Details">
            <FormField
              label="Name"
              name="title"
              required
              value={draft.title}
              error={errors?.title}
              onChange={(event) => {
                const title = event.target.value;
                setDraft((current) => ({ ...current, title, handle: handleEdited ? current.handle : slugify(title) }));
              }}
            />
            <RichTextEditor
              name="description"
              label="Description"
              defaultValue={initial.descriptionHtml}
              onChange={(html) => set("descriptionHtml", html)}
            />
          </Section>
          <Section title="Products">
            <ProductPicker items={products} value={draft.productIds} onChange={(v) => set("productIds", v)} reorder />
          </Section>
        </div>
        <div className="grid min-w-0 gap-4">
          <Section title="Visibility and image">
            <SwitchField label="Published" checked={draft.isPublished} onChange={(v) => set("isPublished", v)} />
            <FormField
              label="Position"
              name="position"
              inputMode="numeric"
              hint="Lower numbers are listed first."
              value={draft.position}
              error={errors?.position}
              onChange={(event) => set("position", event.target.value)}
            />
            <ImageUpload
              name="imagePath"
              label="Image"
              folder="collections"
              defaultValue={initial.imagePath}
              onChange={(path) => set("imagePath", path)}
            />
          </Section>
          <SeoFields
            prefix="/collections/"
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
            <ConfirmAction
              trigger={
                <Button type="button" variant="ghost" className="text-destructive justify-self-start" disabled={busy}>
                  <Trash2 aria-hidden />
                  Delete collection
                </Button>
              }
              title="Delete this collection?"
              description="The products in it stay in your catalogue. This can't be undone."
              action="Delete collection"
              onConfirm={() => fetcher.submit({ intent: "delete" }, { method: "post" })}
            />
          )}
        </div>
        <button type="submit" hidden aria-hidden />
      </form>
      <SaveBar dirty={dirty} blocker={blocker}>
        {busy && <Spinner />}
        <Button type="button" disabled={busy || (Boolean(id) && !dirty)} onClick={save}>
          Save collection
        </Button>
      </SaveBar>
    </>
  );
}
