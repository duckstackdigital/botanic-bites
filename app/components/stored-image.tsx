import { Camera } from "~/components/icons";
import { useRootData } from "~/hooks/use-root-data";
import { imageSrcSet, imageUrl } from "~/lib/image";
import { cn } from "~/lib/utils";

type Props = {
  path: string | null | undefined;
  alt: string;
  /** Tells the browser how wide the image is drawn, e.g. "(min-width: 64rem) 25vw, 50vw". */
  sizes: string;
  className?: string;
  /** Set on the main image above the fold. Everything else loads lazily. */
  priority?: boolean;
};

/** An image from the media bucket, with responsive sizes and a placeholder when there is none. */
export function StoredImage({ path, alt, sizes, className, priority = false }: Props) {
  const { images } = useRootData();
  if (!path) {
    return (
      <span
        className={cn("bg-muted text-muted-foreground/50 grid place-items-center", className)}
        role="img"
        aria-label={alt}
      >
        <Camera className="size-8" strokeWidth={1.25} aria-hidden />
      </span>
    );
  }
  return (
    <img
      src={imageUrl(path, images, 960)}
      srcSet={imageSrcSet(path, images)}
      sizes={sizes}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn("bg-muted outline-foreground/10 object-cover outline-1 -outline-offset-1", className)}
    />
  );
}
