import { ArrowRight } from "lucide-react";
import { Link, useRouteLoaderData } from "react-router";
import {
  allCards,
  publishedCollections,
  publishedGuides,
  toTiles,
  withPlantPhotos,
} from "~/components/store/catalog.server";
import { CollectionTile } from "~/components/store/collection-tile";
import { GuideList } from "~/components/store/guide-list";
import { isAllCollection } from "~/components/store/matching";
import { ProductGrid } from "~/components/store/product-card";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { BEGINNER_COLLECTION } from "~/lib/constants";
import { sessionContext } from "~/lib/context.server";
import { seo } from "~/lib/seo";
import type { StoreLayoutData } from "~/routes/store/layout";
import type { Route } from "./+types/home";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const [products, collections, guides] = await Promise.all([
    allCards(db),
    publishedCollections(db),
    publishedGuides(db, 3),
  ]);
  const featured = products.filter((product) => product.is_featured);
  const beginners = products.filter((product) => product.collection_handles.includes(BEGINNER_COLLECTION)).slice(0, 4);
  const tiles = toTiles(collections, products);
  // allCards is already newest first within stock, so it doubles as the fallback.
  const best = (featured.length ? featured : products).slice(0, 8);
  return {
    best,
    beginners,
    collections: tiles.filter((tile) => tile.count > 0 && !isAllCollection(tile.handle)),
    guides: withPlantPhotos(guides, tiles),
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
  const { best, beginners, collections, guides } = loaderData;
  return (
    <>
      <Hero />
      {beginners.length > 0 && (
        <Section
          title="Good first plants"
          link={{ to: `/collections/${BEGINNER_COLLECTION}`, about: "good first plants" }}
        >
          <ProductGrid products={beginners} eagerCount={0} />
        </Section>
      )}
      {collections.length > 0 && (
        <Section title="Shop by collection" link={{ to: "/collections", about: "collections" }}>
          <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-0">
            {collections.map((collection) => (
              <li
                key={collection.handle}
                className="w-[62vw] shrink-0 snap-start sm:w-64 lg:w-auto lg:nth-[n+5]:hidden"
              >
                <CollectionTile collection={collection} sizes="(min-width: 64rem) 19rem, 62vw" />
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Our best bites" link={{ to: "/collections/shop-all", about: "plants" }}>
        {best.length ? (
          <ProductGrid products={best} eagerCount={0} />
        ) : (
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
        )}
      </Section>
      {guides.length > 0 && (
        <div className="bg-card mt-16 border-y py-12">
          <div className="container-page">
            <SectionHeading title="Keep them thriving" link={{ to: "/care-guides", about: "care guides" }} />
            <GuideList guides={guides} />
          </div>
        </div>
      )}
    </>
  );
}

function Hero() {
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  const settings = layout?.settings;
  const imageClass = "absolute inset-0 size-full object-cover object-[50%_30%]";
  return (
    <section className="bg-primary text-primary-foreground grid lg:min-h-[38rem] lg:grid-cols-2">
      <div className="relative h-[52svh] min-h-72 lg:order-2 lg:h-auto">
        {settings?.hero_image_path ? (
          <StoredImage
            path={settings.hero_image_path}
            alt=""
            sizes="(min-width: 64rem) 50vw, 100vw"
            priority
            className={imageClass}
          />
        ) : (
          <img
            src="/brand/hero.webp"
            srcSet="/brand/hero-sm.webp 1000w, /brand/hero.webp 1792w"
            sizes="(min-width: 64rem) 50vw, 100vw"
            alt="A potted Venus flytrap held in one hand"
            width={1792}
            height={2400}
            fetchPriority="high"
            className={imageClass}
          />
        )}
      </div>
      <div className="flex flex-col justify-center px-4 py-7 sm:px-6 lg:items-end lg:py-16 lg:pr-12 lg:pl-8">
        <div className="lg:w-full lg:max-w-[35rem]">
          <h1 className="text-4xl leading-tight font-medium sm:text-5xl lg:text-6xl">{settings?.hero_heading}</h1>
          {settings?.hero_text && <p className="mt-3 max-w-md text-lg opacity-85">{settings.hero_text}</p>}
          <Button asChild size="lg" variant="secondary" className="mt-6 w-full sm:w-auto">
            <Link to="/collections/shop-all">Shop all plants</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** `about` finishes "See all" for screen readers. */
type SectionLink = { to: string; about: string };

function SectionHeading({ title, link }: { title: string; link: SectionLink }) {
  return (
    <div className="mb-6 flex items-baseline justify-between gap-x-4">
      <h2 className="text-2xl font-medium sm:text-3xl">{title}</h2>
      <Link
        to={link.to}
        className="text-brand inline-flex min-h-11 shrink-0 items-center gap-1 underline-offset-4 hover:underline"
      >
        See all<span className="sr-only"> {link.about}</span>
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

function Section({ title, link, children }: { title: string; link: SectionLink; children: React.ReactNode }) {
  return (
    <section className="container-page mt-14 lg:mt-20">
      <SectionHeading title={title} link={link} />
      {children}
    </section>
  );
}
