import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Camera, ImagePlus, Trash2 } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { pluralise } from "~/lib/format";
import type { ImageDraft } from "~/lib/products.server";
import { cn } from "~/lib/utils";
import { uploadImage } from "./image-upload";

type Props = {
  images: ImageDraft[];
  /** Takes an updater because uploads finish while the owner keeps typing. */
  onChange: (update: (images: ImageDraft[]) => ImageDraft[]) => void;
  /** How many photos are still on their way, so saving can wait for them. */
  onUploading?: (count: number) => void;
};

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export function ImageManager({ images, onChange, onUploading }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [failed, setFailed] = useState<{ file: File; reason: string }[]>([]);
  const [dragged, setDragged] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => onUploading?.(uploading), [uploading, onUploading]);

  async function upload(files: File[]) {
    setFailed((current) => current.filter((item) => !files.includes(item.file)));
    setUploading((count) => count + files.length);
    // One at a time keeps the chosen order and is kinder to a weak signal.
    for (const file of files) {
      try {
        const image = await uploadImage(file, "products");
        onChange((current) => [...current, { ...image, alt: "" }]);
      } catch (cause) {
        const reason = cause instanceof Error ? cause.message : "Check your connection and try again.";
        setFailed((current) => [...current, { file, reason }]);
      }
      setUploading((count) => count - 1);
    }
  }

  const reorder = (from: number, to: number) => {
    onChange((current) => move(current, from, to));
    setAnnouncement(`Photo moved to position ${to + 1} of ${images.length}`);
  };

  const remove = (index: number) => {
    const image = images[index];
    onChange((current) => current.filter((item) => item !== image));
    toast("Photo removed", {
      action: {
        label: "Undo",
        onClick: () => onChange((current) => [...current.slice(0, index), image, ...current.slice(index)]),
      },
    });
  };

  return (
    <div className="grid gap-3">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label="Add photos"
        onChange={(event) => {
          void upload([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      {images.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image, index) => (
            <li
              key={image.id ?? image.path}
              draggable
              onDragStart={() => setDragged(index)}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => dragged !== null && event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged !== null && dragged !== index) reorder(dragged, index);
                setDragged(null);
              }}
              className={cn("grid content-start gap-1.5", dragged === index && "opacity-50")}
            >
              <div className="relative">
                <StoredImage
                  path={image.path}
                  alt={image.alt || `Photo ${index + 1}`}
                  sizes="(min-width: 40rem) 14rem, 45vw"
                  className="aspect-square w-full rounded-lg"
                />
                {index === 0 && (
                  <span className="bg-card absolute top-1.5 left-1.5 rounded-md px-2 py-0.5 text-xs">Main photo</span>
                )}
              </div>
              <div className="flex justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={index === 0}
                  aria-label={`Move photo ${index + 1} earlier`}
                  onClick={() => reorder(index, index - 1)}
                >
                  <ArrowLeft aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={index === images.length - 1}
                  aria-label={`Move photo ${index + 1} later`}
                  onClick={() => reorder(index, index + 1)}
                >
                  <ArrowRight aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <Input
                aria-label={`Description of photo ${index + 1}`}
                placeholder="Describe the photo"
                value={image.alt}
                maxLength={300}
                onChange={(event) =>
                  onChange((current) =>
                    current.map((item, i) => (i === index ? { ...item, alt: event.target.value } : item)),
                  )
                }
              />
            </li>
          ))}
        </ol>
      )}
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn("w-full", images.length === 0 && "h-32 flex-col border-dashed")}
        onClick={() => input.current?.click()}
      >
        {uploading ? (
          <Spinner />
        ) : images.length ? (
          <ImagePlus aria-hidden />
        ) : (
          <Camera className="size-6" aria-hidden />
        )}
        {uploading ? `Uploading ${uploading}` : images.length ? "Add more photos" : "Take or choose photos"}
      </Button>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {failed.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-destructive min-w-0 text-sm">
            {pluralise(failed.length, "photo")} didn't upload. {failed[0].reason}
          </p>
          <Button type="button" variant="outline" onClick={() => void upload(failed.map((item) => item.file))}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
