import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { pluralise } from "~/lib/format";
import type { CollectionTileData } from "./catalog.server";

export function CollectionTile({ collection, sizes }: { collection: CollectionTileData; sizes: string }) {
  return (
    <article className="group relative">
      <div className="aspect-[3/4] overflow-hidden rounded-lg">
        <StoredImage
          path={collection.image_path}
          alt=""
          sizes={sizes}
          className="size-full transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <h3 className="mt-3 text-lg leading-snug font-medium">
        <Link to={`/collections/${collection.handle}`} prefetch="intent" className="after:absolute after:inset-0">
          {collection.title}
        </Link>
      </h3>
      <p className="text-muted-foreground text-sm">{pluralise(collection.count, "product")}</p>
    </article>
  );
}
