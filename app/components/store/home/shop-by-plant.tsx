import type { CollectionTileData } from "../catalog.server";
import { CollectionTile } from "../collection-tile";
import { SectionHeading } from "./section-heading";

export function ShopByPlant({ collections }: { collections: CollectionTileData[] }) {
  return (
    <section id="shop-by-plant" className="container-page scroll-mt-14 pb-14 lg:pb-20">
      <div className="border-t pt-14 lg:pt-20">
        <SectionHeading title="Shop by plant" link={{ to: "/collections", about: "collections" }} />
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
          {collections.map((collection) => (
            <li key={collection.handle}>
              <CollectionTile collection={collection} sizes="(min-width: 48rem) 25vw, 50vw" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
