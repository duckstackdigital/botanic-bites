import { Link, useRouteLoaderData } from "react-router";
import { allCards, publishedCollections, showcase, toTiles } from "~/components/store/catalog.server";
import { CareRules } from "~/components/store/home/care-rules";
import { Hero } from "~/components/store/home/hero";
import { InStock } from "~/components/store/home/in-stock";
import { ShopByPlant } from "~/components/store/home/shop-by-plant";
import { isAllCollection } from "~/components/store/matching";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { sessionContext } from "~/lib/context.server";
import { deliveryNote } from "~/lib/delivery";
import { formatMoney } from "~/lib/format";
import { seo } from "~/lib/seo";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/home";

const SHOWCASE_SIZE = 8;

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const [products, collections] = await Promise.all([allCards(db), publishedCollections(db)]);
  const tiles = toTiles(collections, products);
  const plants = showcase(products, collections);
  return {
    inStock: plants.slice(0, SHOWCASE_SIZE),
    inStockTotal: products.filter((product) => product.in_stock).length,
    plantsFromCents: plants.length ? Math.min(...plants.map((plant) => plant.price_min_cents)) : null,
    collections: tiles.filter((tile) => tile.count > 0 && !isAllCollection(tile.handle)),
  };
}

export function meta({ matches }: Route.MetaArgs) {
  return seo({
    title: "Carnivorous plants, grown in South Africa",
    description:
      "Venus flytraps, pitcher plants and sundews, grown and packed by hand in South Africa. Delivery or collection.",
    path: "/",
    siteUrl: matches[0].loaderData.siteUrl,
  });
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { inStock, inStockTotal, plantsFromCents, collections } = loaderData;
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  if (!layout) return null;
  const { settings, delivery } = layout;
  return (
    <>
      <Hero
        heading={settings.hero_heading}
        text={settings.hero_text}
        imagePath={settings.hero_image_path}
        priceNote={[plantsFromCents !== null && `Plants from ${formatMoney(plantsFromCents)}.`, deliveryNote(delivery)]
          .filter(Boolean)
          .join(" ")}
      />
      {collections.length > 0 && <ShopByPlant collections={collections} />}
      {inStock.length > 0 ? <InStock products={inStock} total={inStockTotal} /> : <NothingInStock />}
      <CareRules />
    </>
  );
}

function NothingInStock() {
  return (
    <div className="container-page mt-16">
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>New plants are on the way</EmptyTitle>
          <EmptyDescription>Sign up below and we will email you when they are ready.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link to="/care-guides">Read the care guides</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
