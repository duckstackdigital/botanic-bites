import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { resizeImage } from "~/lib/resize-image";

export type UploadFolder = "products" | "collections" | "pages" | "store" | "campaigns";
export type UploadedImage = { path: string; width: number; height: number };

/** Resizes a photo and stores it. Throws with a message that can be shown as is. */
export async function uploadImage(file: File, folder: string): Promise<UploadedImage> {
  const { blob, width, height } = await resizeImage(file);
  const body = new FormData();
  body.set("folder", folder);
  body.set("file", new File([blob], "photo", { type: blob.type }));
  const response = await fetch("/admin/media", { method: "POST", body }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { ok: boolean; path?: string; message?: string } | null;
  if (!result?.ok || !result.path) {
    throw new Error(result?.message ?? "The photo didn't upload. Check your connection and that you are signed in.");
  }
  return { path: result.path, width, height };
}

type Props = {
  name: string;
  defaultValue?: string | null;
  folder: string;
  label: string;
  /** Lets a form know it has unsaved changes. */
  onChange?: (path: string) => void;
  /** Lets a form wait with saving until the photo has arrived. */
  onBusy?: (busy: boolean) => void;
};

/** A single image with preview, replace and remove. The stored path is submitted under `name`. */
export function ImageUpload({ name, defaultValue, folder, label, onChange, onBusy }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const change = (next: string) => {
    setPath(next);
    onChange?.(next);
  };

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      change((await uploadImage(file, folder)).path);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The photo didn't upload.");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }

  return (
    <fieldset className="grid gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <input type="hidden" name={name} value={path} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {path && (
        <StoredImage
          path={path}
          alt={`${label} preview`}
          sizes="20rem"
          className="aspect-4/3 w-full max-w-xs rounded-lg"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Spinner /> : <ImagePlus aria-hidden />}
          {busy ? "Uploading" : path ? "Replace photo" : "Upload photo"}
        </Button>
        {path && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => change("")}>
            <Trash2 aria-hidden />
            Remove
          </Button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </fieldset>
  );
}
