import { Link } from "react-router";
import { ArrowRight } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { formatMoney, pluralise } from "~/lib/format";
import type { CollectionTileData } from "./catalog.server";
import { PlantArt } from "./plant-art";

type Props = { collection: CollectionTileData; sizes: string; headingLevel?: "h2" | "h3" };

/** A photo uploaded in the admin wins. Without one, the card shows the drawing of its plant. */
export function CollectionTile({ collection, sizes, headingLevel: Heading = "h3" }: Props) {
  const { title, handle, art, line } = collection;
  return (
    <article className="group bg-card text-card-foreground shadow-card relative flex h-full flex-col overflow-hidden rounded-2xl">
      {art ? (
        <PlantArt name={art} className="mx-auto mt-4 aspect-square w-[74%] sm:mt-5 lg:mt-6 lg:w-[68%]" />
      ) : (
        <StoredImage path={collection.image_path} alt="" sizes={sizes} className="aspect-square w-full" />
      )}
      <div className="flex flex-1 flex-col p-4 lg:p-5">
        <Heading className="text-lg leading-snug font-medium">
          <Link to={`/collections/${handle}`} prefetch="intent" className="after:absolute after:inset-0">
            {title}
          </Link>
        </Heading>
        {line && <p className="text-muted-foreground mt-1 text-sm leading-snug lg:text-base">{line}</p>}
        <p className="mt-auto flex items-end justify-between gap-2 pt-3 text-sm font-bold tabular-nums">
          <Availability collection={collection} />
          <ArrowRight
            className="mb-0.5 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden
          />
        </p>
      </div>
    </article>
  );
}

function Availability({ collection: { count, available, from_cents } }: { collection: CollectionTileData }) {
  if (from_cents === null) return <span>{count ? "Sold out for now" : "Coming soon"}</span>;
  return (
    <span>
      {pluralise(available, "variety", "varieties")} from {formatMoney(from_cents)}
    </span>
  );
}
