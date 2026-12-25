import { Link } from "react-router";
import { SpotIcon } from "~/components/spot-icon";
import { allCards, publishedCollections, toTiles } from "~/components/store/catalog.server";
import { CollectionTile } from "~/components/store/collection-tile";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { breadcrumbJsonLd, seo } from "~/lib/seo";
import type { Route } from "./+types/collections";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const [collections, products] = await Promise.all([publishedCollections(db), allCards(db)]);
  return { collections: toTiles(collections, products) };
}

export function meta({ matches }: Route.MetaArgs) {
  const { siteUrl } = matches[0].loaderData;
  return [
    ...seo({
      title: "Collections",
      description: "Browse carnivorous plants and growing supplies by collection.",
      path: "/collections",
      siteUrl,
    }),
    breadcrumbJsonLd(siteUrl, [
      { name: "Home", path: "/" },
      { name: "Collections", path: "/collections" },
    ]),
  ];
}

export default function Collections({ loaderData }: Route.ComponentProps) {
  const { collections } = loaderData;
  return (
    <div className="container-page py-8 lg:py-12">
      <h1 className="mb-6 text-3xl font-medium lg:text-4xl">Collections</h1>
      <h2 className="sr-only">All collections</h2>
      {collections.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
          {collections.map((collection) => (
            <li key={collection.handle}>
              <CollectionTile collection={collection} sizes="(min-width: 64rem) 19rem, 50vw" />
            </li>
          ))}
        </ul>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia>
              <SpotIcon name="grid" />
            </EmptyMedia>
            <EmptyTitle>No collections yet</EmptyTitle>
            <EmptyDescription>You can still browse every plant in the shop.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/collections/shop-all">Shop all plants</Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
}
