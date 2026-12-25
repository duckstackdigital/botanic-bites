import { Copy, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { ConfirmAction } from "~/components/admin/confirm-action";
import { Section, SelectField } from "~/components/admin/editor-fields";
import { useUnsavedGuard } from "~/components/admin/editor-state";
import { BlockEditor } from "~/components/admin/mailroom-block-editor";
import { EmailPreview } from "~/components/admin/mailroom-preview";
import { SendSheet } from "~/components/admin/mailroom-send-sheet";
import type { PickerItem } from "~/components/admin/product-picker";
import { SaveBar } from "~/components/admin/save-bar";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { NativeSelectOption } from "~/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { type Audience, type CampaignDraft, draftProblems } from "~/lib/email/blocks";
import { pluralise } from "~/lib/format";
import { cn } from "~/lib/utils";

export type EditorResult = {
  message?: string;
  error?: string;
  saved?: boolean;
  /** The size of the audience, when sending was refused because it had changed. */
  count?: number;
};
export type PreviewResult = { subject: string; html: string; count: number };

type Props = {
  draft: CampaignDraft;
  preview: PreviewResult;
  products: PickerItem[];
  codes: string[];
  tags: string[];
  fetcherKey: string;
};

function audienceName(audience: Audience) {
  if (audience.type === "tag") return `subscribers tagged "${audience.tag}"`;
  return {
    all: "all subscribers",
    customers: "subscribers who have ordered",
    never_ordered: "subscribers who have not ordered",
  }[audience.type];
}

export function CampaignEditor({ draft: initial, preview: initialPreview, products, codes, tags, fetcherKey }: Props) {
  // The page holds the same fetcher, so its message still shows when this editor is replaced.
  const action = useFetcher<EditorResult>({ key: fetcherKey });
  const previewer = useFetcher<PreviewResult | { error: string }>();
  const [preview, setPreview] = useState(initialPreview);
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [view, setView] = useState("edit");

  const current = JSON.stringify(draft);
  const dirty = current !== saved;
  const submitted = useRef(saved);
  const requested = useRef(saved);
  const stale = current !== requested.current || previewer.state !== "idle";
  const busy = action.state !== "idle";
  const problems = draftProblems(draft);
  const count = preview.count;
  const people = pluralise(count, "person", "people");

  const set = (patch: Partial<CampaignDraft>) => setDraft((previous) => ({ ...previous, ...patch }));
  const submit = (intent: string, extra: Record<string, string> = {}) => {
    submitted.current = current;
    action.submit({ intent, draft: current, ...extra }, { method: "post" });
  };

  const requestPreview = previewer.submit;
  useEffect(() => {
    if (current === requested.current) return;
    const timer = setTimeout(() => {
      requested.current = current;
      requestPreview({ intent: "preview", draft: current }, { method: "post" });
    }, 700);
    return () => clearTimeout(timer);
  }, [current, requestPreview]);

  // A preview that failed leaves the last good one in place.
  useEffect(() => {
    if (previewer.data && "html" in previewer.data) setPreview(previewer.data);
  }, [previewer.data]);

  useEffect(() => {
    if (action.data?.saved) setSaved(submitted.current);
    // So that the next try asks about, and sends, the new number.
    const count = action.data?.count;
    if (count !== undefined) setPreview((previous) => ({ ...previous, count }));
  }, [action.data]);

  const blocker = useUnsavedGuard(dirty, busy);

  const audience = (type: Audience["type"]) =>
    set({ audience: type === "tag" ? { type, tag: tags[0] ?? "" } : { type } });

  return (
    <>
      <ToggleGroup
        type="single"
        variant="outline"
        value={view}
        onValueChange={(value) => value && setView(value)}
        aria-label="Show"
        className="mb-4 w-full lg:hidden"
      >
        <ToggleGroupItem value="edit" className="h-11 flex-1">
          Write
        </ToggleGroupItem>
        <ToggleGroupItem value="preview" className="h-11 flex-1">
          Preview
        </ToggleGroupItem>
      </ToggleGroup>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className={cn("grid min-w-0 grid-cols-1 content-start gap-5", view !== "edit" && "hidden lg:grid")}>
          <Section title="Subject">
            <div className="grid gap-1.5">
              <Label htmlFor="subject">Subject line</Label>
              <Input
                id="subject"
                value={draft.subject}
                maxLength={200}
                onChange={(event) => set({ subject: event.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="preheader">Preview text</Label>
              <Input
                id="preheader"
                value={draft.preheader}
                maxLength={200}
                aria-describedby="preheader-hint"
                onChange={(event) => set({ preheader: event.target.value })}
              />
              <p id="preheader-hint" className="text-muted-foreground text-sm">
                Shown after the subject in most inboxes.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="name">
                Campaign name <span className="text-muted-foreground font-normal">(only you see this)</span>
              </Label>
              <Input
                id="name"
                value={draft.name}
                maxLength={120}
                onChange={(event) => set({ name: event.target.value })}
              />
            </div>
          </Section>
          <Section title="Audience">
            <SelectField
              label="Send to"
              value={draft.audience.type}
              onChange={(value) => audience(value as Audience["type"])}
            >
              <NativeSelectOption value="all">All subscribers</NativeSelectOption>
              <NativeSelectOption value="customers">Subscribers who have ordered</NativeSelectOption>
              <NativeSelectOption value="never_ordered">Subscribers who have not ordered</NativeSelectOption>
              <NativeSelectOption value="tag">Subscribers with a tag</NativeSelectOption>
            </SelectField>
            {draft.audience.type === "tag" && (
              <SelectField
                label="Tag"
                value={draft.audience.tag}
                onChange={(tag) => set({ audience: { type: "tag", tag } })}
              >
                <NativeSelectOption value="">{tags.length ? "Choose a tag" : "No tags yet"}</NativeSelectOption>
                {[...new Set([...tags, ...(draft.audience.tag ? [draft.audience.tag] : [])])].map((tag) => (
                  <NativeSelectOption key={tag} value={tag}>
                    {tag}
                  </NativeSelectOption>
                ))}
              </SelectField>
            )}
            <p role="status" className="text-muted-foreground text-sm">
              {stale ? "Counting" : `${people} will get this.`}
            </p>
          </Section>
          <div className="grid gap-3">
            <h2 className="text-lg font-medium">Content</h2>
            <BlockEditor
              blocks={draft.blocks}
              onChange={(blocks) => set({ blocks })}
              products={products}
              codes={codes}
            />
          </div>
        </div>
        <div className={cn("min-w-0 lg:sticky lg:top-4 lg:self-start", view !== "preview" && "hidden lg:block")}>
          <EmailPreview subject={preview.subject} html={preview.html} busy={stale} />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => submit("duplicate")}>
          <Copy aria-hidden />
          Duplicate
        </Button>
        <ConfirmAction
          trigger={
            <Button type="button" variant="ghost" disabled={busy}>
              <Trash2 aria-hidden />
              Delete draft
            </Button>
          }
          title="Delete this draft?"
          description="The email is removed for good. This cannot be undone."
          action="Delete draft"
          destructive
          onConfirm={() => submit("delete")}
        />
      </div>

      <SaveBar
        dirty={dirty}
        busy={busy && action.formData?.get("intent") === "save"}
        saved={action.data?.saved}
        savedText="Draft saved"
        blocker={blocker}
      >
        <Button type="button" variant="outline" disabled={busy || !dirty} onClick={() => submit("save")}>
          Save draft
        </Button>
        <SendSheet
          problems={problems}
          audience={audienceName(draft.audience)}
          people={people}
          count={count}
          subject={draft.subject}
          counting={stale}
          busy={busy}
          onTest={() => submit("test")}
          onSend={() => submit("send", { expected: String(count) })}
          onSchedule={(scheduledAt) => submit("schedule", { scheduledAt })}
        />
      </SaveBar>
    </>
  );
}
