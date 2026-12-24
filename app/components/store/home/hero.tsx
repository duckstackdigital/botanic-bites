import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Fly } from "./fly";

type Props = {
  heading: string;
  text: string;
  imagePath: string | null;
  /** What it costs, in a sentence: "Plants from R180. R130 by courier, or collect for free." */
  priceNote: string;
};

/** A photo across the whole page with the words on a card. On phones the card overlaps the foot of the photo. */
export function Hero({ heading, text, imagePath, priceNote }: Props) {
  return (
    <section className="relative isolate overflow-x-clip">
      <div className="bg-primary h-[92vw] max-h-[36rem] overflow-hidden lg:absolute lg:inset-0 lg:-z-10 lg:h-auto lg:max-h-none">
        <HeroPhoto imagePath={imagePath} />
      </div>
      <div className="container-page relative -mt-12 sm:-mt-24 lg:mt-0 lg:flex lg:min-h-[min(50rem,calc(100svh-8rem))] lg:items-center lg:py-14">
        <div className="hero-rise bg-card text-card-foreground shadow-card lg:shadow-cast rounded-2xl p-6 sm:p-10 lg:w-[27rem] xl:w-[32rem] xl:p-12">
          <h1 className="max-w-[6em] text-4xl leading-tight font-medium text-wrap sm:text-5xl xl:text-6xl">
            {heading}
            <Fly className="ml-[0.08em] inline-block size-[0.38em] align-baseline" />
          </h1>
          {text && <p className="mt-4 text-lg leading-relaxed xl:mt-5 xl:text-xl">{text}</p>}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row xl:mt-8">
            <Button asChild size="lg" className="h-13 sm:flex-1">
              <Link to="/collections/shop-all" prefetch="intent">
                Shop all plants
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-13 sm:flex-1">
              <a href="#shop-by-plant">Browse by plant</a>
            </Button>
          </div>
          {priceNote && <p className="text-muted-foreground mt-6 border-t pt-4 text-pretty">{priceNote}</p>}
        </div>
      </div>
    </section>
  );
}

/** A photo uploaded in the admin wins. Ours has a wide version, with room for the card beside the plant. */
function HeroPhoto({ imagePath }: { imagePath: string | null }) {
  if (imagePath) {
    return (
      <StoredImage
        path={imagePath}
        alt=""
        sizes="100vw"
        priority
        className="hero-photo size-full object-cover outline-0"
      />
    );
  }
  return (
    <picture>
      <source
        media="(min-width: 64rem)"
        srcSet="/brand/hero-wide-sm.webp 1600w, /brand/hero-wide.webp 2892w"
        sizes="max(100vw, 90rem)"
      />
      <img
        src="/brand/hero.webp"
        srcSet="/brand/hero-sm.webp 1000w, /brand/hero.webp 1792w"
        sizes="100vw"
        alt="A potted Venus flytrap held in one hand"
        width={1792}
        height={2400}
        fetchPriority="high"
        className="hero-photo size-full object-cover object-[50%_60%] lg:object-[47%_50%]"
      />
    </picture>
  );
}
