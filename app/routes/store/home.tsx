import { ArrowRight } from "lucide-react";
import { Link, useRouteLoaderData } from "react-router";
import { allCards, publishedCollections, publishedGuides, toTiles } from "~/components/store/catalog.server";
import { CollectionTile } from "~/components/store/collection-tile";
import { GuideList } from "~/components/store/guide-list";
import { ProductGrid } from "~/components/store/product-card";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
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
  // allCards is already newest first within stock, so it doubles as the fallback.
  const best = (featured.length ? featured : products).slice(0, 8);
  return { best, collections: toTiles(collections, products), guides };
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
  const { best, collections, guides } = loaderData;
  return (
    <>
      <Hero />
      {collections.length > 0 && (
        <Section title="Shop by collection" link={{ to: "/collections", label: "All collections" }}>
          <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-0">
            {collections.map((collection) => (
              <li key={collection.handle} className="w-[62vw] shrink-0 snap-start sm:w-64 lg:w-auto">
                <CollectionTile collection={collection} sizes="(min-width: 64rem) 19rem, 62vw" />
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Our best bites" link={{ to: "/collections/shop-all", label: "Shop all" }}>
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
            <SectionHeading title="Keep them thriving" link={{ to: "/care-guides", label: "All care guides" }} />
            <GuideList guides={guides} />
          </div>
        </div>
      )}
      <Fulfilment />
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
      <div className="flex flex-col justify-center px-4 py-7 sm:px-6 lg:items-end lg:px-12 lg:py-16">
        <div className="lg:w-full lg:max-w-lg">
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

type SectionLink = { to: string; label: string };

function SectionHeading({ title, link }: { title: string; link: SectionLink }) {
  return (
    <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4">
      <h2 className="text-2xl font-medium sm:text-3xl">{title}</h2>
      <Link
        to={link.to}
        className="text-brand inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
      >
        {link.label}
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

function Fulfilment() {
  const settings = useRouteLoaderData<StoreLayoutData>("routes/store/layout")?.settings;
  if (!settings) return null;
  return (
    <section className="container-page mt-14 grid gap-8 md:grid-cols-[1fr_2fr] lg:mt-20">
      <h2 className="text-2xl font-medium sm:text-3xl">Delivery and collection</h2>
      <dl className="grid gap-6 sm:grid-cols-2">
        {settings.dispatch_note && (
          <div className="border-t pt-4">
            <dt className="font-bold">Courier delivery</dt>
            <dd className="text-muted-foreground mt-1">{settings.dispatch_note}</dd>
          </div>
        )}
        {settings.pickup_address && (
          <div className="border-t pt-4">
            <dt className="font-bold">Collect from {settings.pickup_name || "us"}</dt>
            <dd className="text-muted-foreground mt-1">
              {settings.pickup_address}
              <br />
              {settings.pickup_hours}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
