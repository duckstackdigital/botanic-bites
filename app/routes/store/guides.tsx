import { Link } from "react-router";
import { SpotIcon } from "~/components/spot-icon";
import {
  allCards,
  inCollectionOrder,
  publishedCollections,
  publishedGuides,
  toTiles,
  withPlantPhotos,
} from "~/components/store/catalog.server";
import { GuideList } from "~/components/store/guide-list";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/guides";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const [guides, collections, products] = await Promise.all([
    publishedGuides(db),
    publishedCollections(db),
    allCards(db),
  ]);
  const tiles = toTiles(collections, products);
  return { guides: inCollectionOrder(withPlantPhotos(guides, tiles), tiles) };
}

export function meta({ matches }: Route.MetaArgs) {
  return seo({
    title: "Care guides",
    description: "How to water, light, feed and overwinter carnivorous plants in South Africa.",
    path: "/care-guides",
    siteUrl: matches[0].loaderData.siteUrl,
  });
}

export default function Guides({ loaderData }: Route.ComponentProps) {
  return (
    <div className="container-page py-8 lg:py-12">
      <h1 className="mb-8 text-3xl font-medium lg:text-4xl">Care guides</h1>
      {loaderData.guides.length ? (
        <GuideList guides={loaderData.guides} headingLevel="h2" />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia>
              <SpotIcon name="book" />
            </EmptyMedia>
            <EmptyTitle>No care guides yet</EmptyTitle>
            <EmptyDescription>Ask us about your plant and we will help.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/pages/contact">Contact us</Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
}
