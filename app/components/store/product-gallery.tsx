import { useEffect, useRef, useState } from "react";
import { StoredImage } from "~/components/stored-image";
import { cn } from "~/lib/utils";
import { LeadPhoto } from "./product-photo";

export type GalleryImage = { id: string; path: string; alt: string; variantId: string | null };

type Props = { images: GalleryImage[]; title: string; handle: string; variantId: string };

const LARGE_PHOTO = "(min-width: 80rem) 36rem, 50vw";

/** Swipe on phones; large image with thumbnails on desktop. */
export function ProductGallery({ images, title, handle, variantId }: Props) {
  const linked = Math.max(
    0,
    images.findIndex((image) => image.variantId === variantId),
  );
  const [active, setActive] = useState(linked);
  const strip = useRef<HTMLUListElement>(null);

  // Show the picture of the chosen option.
  useEffect(() => {
    setActive(linked);
    strip.current?.scrollTo({ left: linked * strip.current.clientWidth });
  }, [linked]);

  if (!images.length) {
    return <StoredImage path={null} alt={title} sizes="100vw" className="aspect-[3/4] w-full rounded-lg" />;
  }
  const current = images[active] ?? images[0];
  const many = images.length > 1;

  return (
    <div>
      <div className="relative -mx-4 sm:mx-0 lg:hidden">
        <ul
          ref={strip}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll through the photos
          tabIndex={0}
          aria-label="Product photos"
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            setActive(Math.round(scrollLeft / clientWidth));
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        >
          {images.map((image, index) => (
            <li key={image.id} className="w-full shrink-0 snap-center">
              {index === 0 ? (
                <LeadPhoto
                  path={image.path}
                  alt={image.alt || title}
                  handle={handle}
                  sizes="100vw"
                  className="aspect-[3/4] max-h-[65svh] w-full sm:rounded-lg"
                />
              ) : (
                <StoredImage
                  path={image.path}
                  alt={image.alt || `${title}, photo ${index + 1}`}
                  sizes="100vw"
                  className="aspect-[3/4] max-h-[65svh] w-full max-sm:outline-0 sm:rounded-lg"
                />
              )}
            </li>
          ))}
        </ul>
        {many && (
          <p className="bg-background/85 absolute right-3 bottom-3 rounded-md px-2 py-1 text-sm tabular-nums">
            {active + 1} / {images.length}
          </p>
        )}
      </div>

      <div className="hidden gap-3 lg:flex">
        {many && (
          <ul className="flex w-20 shrink-0 flex-col gap-2">
            {images.map((image, index) => (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => setActive(index)}
                  aria-label={`Show photo ${index + 1}`}
                  aria-current={index === active}
                  className={cn(
                    "block w-full overflow-hidden rounded-md border-2",
                    index === active ? "border-brand" : "border-transparent",
                  )}
                >
                  <StoredImage path={image.path} alt="" sizes="5rem" className="aspect-[3/4] w-full" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {active === 0 ? (
          <LeadPhoto
            path={current.path}
            alt={current.alt || title}
            handle={handle}
            sizes={LARGE_PHOTO}
            className="aspect-[3/4] min-w-0 flex-1 rounded-lg"
          />
        ) : (
          <StoredImage
            path={current.path}
            alt={current.alt || title}
            sizes={LARGE_PHOTO}
            priority
            className="aspect-[3/4] min-w-0 flex-1 rounded-lg"
          />
        )}
      </div>
    </div>
  );
}
