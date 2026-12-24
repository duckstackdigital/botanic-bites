import { cn } from "~/lib/utils";
import type { PlantArtName } from "./plant-kinds";

/** One of the drawings in public/plants. They sit beside the plant's name, so they need no description. */
export function PlantArt({ name, className }: { name: PlantArtName; className?: string }) {
  return (
    <img
      src={`/plants/${name}.svg`}
      alt=""
      width={160}
      height={160}
      loading="lazy"
      decoding="async"
      className={cn("plant-art", className)}
    />
  );
}
