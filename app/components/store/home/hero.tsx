import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { Fly } from "./fly";

type Props = {
  heading: string;
  text: string;
  imagePath: string | null;
  /** How plants get to you, in a sentence: "R130 by courier, or collect for free." */
  deliveryNote: string | null;
};

/** Words on the page, the photo in its own frame beside them. On phones the photo comes first. */
export function Hero({ heading, text, imagePath, deliveryNote }: Props) {
  return (
    <section className="container-page grid gap-8 py-4 sm:py-6 lg:min-h-[min(44rem,calc(100svh-3.5rem))] lg:grid-cols-[5fr_6fr] lg:gap-16 lg:py-10">
      <div className="order-2 flex flex-col justify-center lg:order-1">
        <Heading heading={heading} className="text-4xl sm:text-5xl xl:text-6xl" />
        {text && <p className="text-muted-foreground mt-5 max-w-md text-lg leading-relaxed">{text}</p>}
        <div className="mt-8 flex flex-col items-center gap-2 sm:flex-row sm:gap-6">
          <Button asChild size="lg" className="h-13 w-full px-8 sm:w-auto">
            <Link to="/collections/shop-all" prefetch="intent">
              Shop all plants
            </Link>
          </Button>
          <Button asChild size="lg" variant="link" className="px-0">
            <a href="#shop-by-plant">Browse by plant</a>
          </Button>
        </div>
        {deliveryNote && <p className="text-muted-foreground mt-8 border-t pt-5">{deliveryNote}</p>}
      </div>
      <div className="relative order-1 aspect-[4/3] overflow-hidden rounded-2xl lg:order-2 lg:aspect-auto">
        <Photo imagePath={imagePath} className="absolute inset-0 object-[50%_54%] lg:object-[76%_50%]" />
      </div>
    </section>
  );
}

function Heading({ heading, className }: { heading: string; className: string }) {
  return (
    // The text size classes carry their own line height, so ours has to come after them.
    <h1 className={cn("max-w-[9em] font-medium", className, "leading-tight")}>
      {heading}
      <Fly className="ml-[0.08em] inline-block size-[0.38em] align-baseline" />
    </h1>
  );
}

/** A photo uploaded in the admin wins. Ours has a wide version for large screens. */
function Photo({ imagePath, className }: { imagePath: string | null; className: string }) {
  const classes = cn("size-full object-cover", className);
  if (imagePath) {
    return <StoredImage path={imagePath} alt="" sizes="(min-width: 64rem) 55vw, 100vw" priority className={classes} />;
  }
  return (
    <picture>
      <source
        media="(min-width: 64rem)"
        srcSet="/brand/hero-wide-sm.webp 1600w, /brand/hero-wide.webp 2892w"
        sizes="100rem"
      />
      <img
        src="/brand/hero.webp"
        srcSet="/brand/hero-sm.webp 1000w, /brand/hero.webp 1792w"
        sizes="100vw"
        alt="A potted Venus flytrap held in one hand"
        width={1792}
        height={2400}
        fetchPriority="high"
        className={classes}
      />
    </picture>
  );
}
