import { Copy, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useFetcher } from "react-router";
import { BlockEditor } from "~/components/admin/mailroom-block-editor";
import { Confirm } from "~/components/admin/mailroom-parts";
import { EmailPreview } from "~/components/admin/mailroom-preview";
import type { PickerItem } from "~/components/admin/product-picker";
import { SaveBar } from "~/components/admin/product-save-bar";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { type Audience, type CampaignDraft, draftProblems } from "~/lib/email/blocks";
import { pluralise, toLocalInput } from "~/lib/format";
import { cn } from "~/lib/utils";

export type EditorResult = { message?: string; error?: string; saved?: boolean };
export type PreviewResult = { subject: string; html: string; count: number };

type Props = {
  draft: CampaignDraft;
  preview: PreviewResult;
  products: PickerItem[];
  codes: string[];
  tags: string[];
  fetcherKey: string;
};

export function CampaignEditor({ draft: initial, preview: initialPreview, products, codes, tags, fetcherKey }: Props) {
  // The page holds the same fetcher, so its message still shows when this editor is replaced.
  const action = useFetcher<EditorResult>({ key: fetcherKey });
  const previewer = useFetcher<PreviewResult>();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [view, setView] = useState("edit");
  const [scheduledAt, setScheduledAt] = useState("");

  const current = JSON.stringify(draft);
  const dirty = current !== saved;
  const submitted = useRef(saved);
  const requested = useRef(saved);
  const preview = previewer.data ?? initialPreview;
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

  useEffect(() => {
    if (action.data?.saved) setSaved(submitted.current);
  }, [action.data]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && action.state === "idle" && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((event) => dirty && event.preventDefault());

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

      <div className="grid gap-6 lg:grid-cols-2">
        <div className={cn("grid min-w-0 content-start gap-5", view !== "edit" && "hidden lg:grid")}>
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
          <div className="grid gap-1.5">
            <Label htmlFor="audience">Send to</Label>
            <NativeSelect
              id="audience"
              value={draft.audience.type}
              onChange={(event) => audience(event.target.value as Audience["type"])}
            >
              <NativeSelectOption value="all">All subscribers</NativeSelectOption>
              <NativeSelectOption value="customers">Subscribers who have ordered</NativeSelectOption>
              <NativeSelectOption value="never_ordered">Subscribers who have not ordered</NativeSelectOption>
              <NativeSelectOption value="tag">Subscribers with a tag</NativeSelectOption>
            </NativeSelect>
            {draft.audience.type === "tag" && (
              <NativeSelect
                aria-label="Tag"
                value={draft.audience.tag}
                onChange={(event) => set({ audience: { type: "tag", tag: event.target.value } })}
              >
                <NativeSelectOption value="">{tags.length ? "Choose a tag" : "No tags yet"}</NativeSelectOption>
                {[...new Set([...tags, ...(draft.audience.tag ? [draft.audience.tag] : [])])].map((tag) => (
                  <NativeSelectOption key={tag} value={tag}>
                    {tag}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <p role="status" className="text-muted-foreground text-sm">
              {stale ? "Counting" : `${people} will get this.`}
            </p>
          </div>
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

      {problems.length > 0 && (
        <Alert className="mt-6">
          <AlertTitle>Before you can send</AlertTitle>
          <AlertDescription>
            <ul>
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => submit("duplicate")}>
          <Copy aria-hidden />
          Duplicate
        </Button>
        <Confirm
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

      <SaveBar dirty={dirty} blocker={blocker}>
        <Button type="button" variant="ghost" className="h-11" disabled={busy} onClick={() => submit("test")}>
          Send test to me
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={busy || !dirty}
          onClick={() => submit("save")}
        >
          Save draft
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" className="h-11" disabled={busy || problems.length > 0}>
              Schedule
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule this campaign</DialogTitle>
              <DialogDescription>
                It goes to whoever is in the audience at that moment, currently {people}.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="scheduledAt">Send at (South African time)</Label>
              <Input
                id="scheduledAt"
                type="datetime-local"
                value={scheduledAt}
                min={toLocalInput(new Date().toISOString())}
                onChange={(event) => setScheduledAt(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" disabled={!scheduledAt || busy} onClick={() => submit("schedule", { scheduledAt })}>
                Schedule campaign
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Confirm
          trigger={
            <Button type="button" className="h-11" disabled={busy || stale || problems.length > 0 || count === 0}>
              Send now
            </Button>
          }
          title={`Send to ${people}?`}
          description={`"${draft.subject}" goes to ${people} straight away. Emails that have gone out cannot be recalled.`}
          action={`Send to ${people}`}
          onConfirm={() => submit("send", { expected: String(count) })}
        />
      </SaveBar>
    </>
  );
}
