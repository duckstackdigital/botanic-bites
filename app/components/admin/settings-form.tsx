import { type ReactNode, useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import type { FieldErrors } from "~/lib/forms.server";
import { type ActionResult, useActionToast } from "./action-toast";
import { useUnsavedGuard } from "./editor-state";
import { SaveBar } from "./save-bar";

type Fields = {
  errors: FieldErrors;
  /** For fields that change without typing, such as a removed photo. */
  changed: () => void;
  setUploading: (uploading: boolean) => void;
};

type Props = {
  intent: string;
  submit: string;
  readOnly: boolean;
  children: (fields: Fields) => ReactNode;
};

/** One group of settings, saved together from a save bar. */
export function SettingsForm({ intent, submit, readOnly, children }: Props) {
  const fetcher = useFetcher<ActionResult & { errors?: FieldErrors }>();
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [answered, setAnswered] = useState(fetcher.data);
  useActionToast(fetcher.data);
  if (answered !== fetcher.data) {
    setAnswered(fetcher.data);
    if (fetcher.data?.message) setDirty(false);
  }
  const busy = fetcher.state !== "idle";
  // The sections live in the query string, so switching one has to be guarded too.
  const blocker = useUnsavedGuard(dirty || uploading, busy, true);
  const errors = fetcher.data?.errors ?? {};
  const changed = () => setDirty(true);

  return (
    <fetcher.Form method="post" onChange={changed}>
      <input type="hidden" name="intent" value={intent} />
      <fieldset disabled={readOnly} className="grid min-w-0 grid-cols-1 gap-4 pb-4">
        {children({ errors, changed, setUploading })}
      </fieldset>
      {!readOnly && (
        <SaveBar
          dirty={dirty}
          busy={busy}
          saved={Boolean(fetcher.data?.message)}
          problems={Object.keys(errors).length}
          waiting={uploading ? "Waiting for 1 photo" : undefined}
          blocker={blocker}
        >
          <Button type="submit" disabled={busy || uploading || !dirty}>
            {submit}
          </Button>
        </SaveBar>
      )}
    </fetcher.Form>
  );
}
