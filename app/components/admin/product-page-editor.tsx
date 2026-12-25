import { useState } from "react";
import type { useFetcher } from "react-router";
import { FormField } from "~/components/form-field";
import { Trash2 } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { slugify } from "~/lib/format";
import { ConfirmAction } from "./confirm-action";
import { Section, SwitchField } from "./editor-fields";
import { HeaderStatus, LiveNotice } from "./editor-header";
import { useDraft, useUnsavedGuard } from "./editor-state";
import { ImageUpload } from "./image-upload";
import { PageHeader } from "./page-header";
import { SeoFields } from "./product-seo";
import { RichTextEditor } from "./rich-text-editor";
import { ErrorSummary, SaveBar } from "./save-bar";

export type PageDraft = {
  title: string;
  handle: string;
  excerpt: string;
  bodyHtml: string;
  imagePath: string;
  isPublished: boolean;
  seoTitle: string;
  seoDescription: string;
};

const KINDS = {
  guide: { noun: "guide", prefix: "/care-guides/" },
  page: { noun: "page", prefix: "/pages/" },
  policy: { noun: "policy", prefix: "/policies/" },
};

type Props = {
  id: string | null;
  kind: keyof typeof KINDS;
  draft: PageDraft;
  liveHandle: string | null;
  /** The last save worked. */
  saved: boolean;
  fetcher: ReturnType<typeof useFetcher<{ errors?: Record<string, string> }>>;
};

export function PageEditor({ id, kind, draft: initial, liveHandle, fetcher, saved }: Props) {
  const { draft, setDraft, set, dirty } = useDraft(initial);
  const [handleEdited, setHandleEdited] = useState(Boolean(id));
  const [uploading, setUploading] = useState(false);
  const busy = fetcher.state !== "idle";
  const blocker = useUnsavedGuard(dirty || uploading, busy);
  const errors = fetcher.data?.errors;
  const { noun, prefix } = KINDS[kind];
  const liveUrl = liveHandle ? `${prefix}${liveHandle}` : null;
  const save = () => fetcher.submit({ page: JSON.stringify(draft) }, { method: "post" });

  return (
    <>
      <PageHeader
        title={id ? initial.title : `Add ${noun}`}
        back={{ to: `/admin/content?status=${kind}`, label: "Content" }}
        description={liveUrl && <HeaderStatus to={liveUrl} />}
      />
      <ErrorSummary errors={errors} />
      <form
        className="mt-4 grid grid-cols-1 items-start gap-4 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Section title="Content">
          <FormField
            label="Title"
            name="title"
            required
            value={draft.title}
            error={errors?.title}
            onChange={(event) => {
              const title = event.target.value;
              setDraft((current) => ({ ...current, title, handle: handleEdited ? current.handle : slugify(title) }));
            }}
          />
          <FormField
            label="Summary"
            name="excerpt"
            multiline
            rows={3}
            maxLength={500}
            hint="Shown in lists and previews."
            value={draft.excerpt}
            onChange={(event) => set("excerpt", event.target.value)}
          />
          <RichTextEditor
            name="body"
            label="Text"
            defaultValue={initial.bodyHtml}
            onChange={(html) => set("bodyHtml", html)}
          />
        </Section>
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Section title="Visibility and image">
            <SwitchField label="Published" checked={draft.isPublished} onChange={(v) => set("isPublished", v)} />
            <ImageUpload
              name="imagePath"
              label="Image"
              folder="pages"
              defaultValue={initial.imagePath}
              onChange={(path) => set("imagePath", path)}
              onBusy={setUploading}
            />
          </Section>
          <SeoFields
            prefix={prefix}
            title={draft.title}
            handle={draft.handle}
            seoTitle={draft.seoTitle}
            seoDescription={draft.seoDescription}
            fallbackDescription={draft.excerpt || draft.bodyHtml}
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
                  Delete {noun}
                </Button>
              }
              title={`Delete this ${noun}?`}
              description="It disappears from the shop and links to it stop working. This can't be undone."
              action={`Delete ${noun}`}
              destructive
              onConfirm={() => fetcher.submit({ intent: "delete" }, { method: "post" })}
            />
          )}
        </div>
        <button type="submit" hidden aria-hidden />
      </form>
      <SaveBar
        dirty={dirty}
        busy={busy}
        saved={saved}
        savedText={liveUrl ? <LiveNotice to={liveUrl} /> : "Saved"}
        problems={Object.keys(errors ?? {}).length}
        waiting={uploading ? "Waiting for 1 photo" : undefined}
        blocker={blocker}
      >
        <Button type="button" disabled={busy || uploading || (Boolean(id) && !dirty)} onClick={save}>
          Save {noun}
        </Button>
      </SaveBar>
    </>
  );
}
