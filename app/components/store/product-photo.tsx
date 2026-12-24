import { useNavigationType, useViewTransitionState } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { cn } from "~/lib/utils";

type PhotoProps = { path: string | null; alt: string; handle: string; priority?: boolean };

export const CARD_PHOTO_SIZES = "(min-width: 80rem) 19rem, (min-width: 48rem) 30vw, 50vw";

/** Only the photo that is moving gets a name, so the same plant twice on one page never clashes. */
function usePhotoName(handle: string) {
  const moving = useViewTransitionState(`/products/${handle}`);
  return moving ? { viewTransitionName: `plant-${handle}` } : undefined;
}

export function CardPhoto({ path, alt, handle, priority }: PhotoProps) {
  return (
    <div className="plant-photo aspect-[3/4] overflow-hidden rounded-lg" style={usePhotoName(handle)}>
      <StoredImage path={path} alt={alt} sizes={CARD_PHOTO_SIZES} priority={priority} className="size-full" />
    </div>
  );
}

/** The first photo on the product page. Arriving from a card, the card's own file shows until the large one loads. */
export function LeadPhoto({ path, alt, handle, sizes, className }: PhotoProps & { sizes: string; className?: string }) {
  const fromCard = useNavigationType() === "PUSH";
  return (
    <div className={cn("plant-photo relative overflow-hidden", className)} style={usePhotoName(handle)}>
      {fromCard && (
        <StoredImage path={path} alt="" sizes={CARD_PHOTO_SIZES} priority className="absolute inset-0 size-full" />
      )}
      <StoredImage
        path={path}
        alt={alt}
        sizes={sizes}
        priority
        className={cn("relative size-full", fromCard && "bg-transparent")}
      />
    </div>
  );
}
