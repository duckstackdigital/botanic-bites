import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { SectionHeading } from "./section-heading";

/** What every care guide on the site agrees on. */
const RULES = [
  {
    title: "Rain water, never tap",
    text: "Distilled or reverse osmosis water works too. The minerals in tap water build up and harm the plant.",
  },
  {
    title: "As much light as it asks for",
    text: "Some want six hours of full sun, others a bright spot out of it. The guide for your plant says which.",
  },
  {
    title: "Poor soil, no fertiliser",
    text: "They evolved to live off insects. Potting soil and plant food damage the roots.",
  },
];

export function CareRules() {
  return (
    <section className="container-page">
      <div className="border-t pt-14 lg:pt-20">
        <SectionHeading title="Three rules keep them alive" />
        <ul className="grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
          {RULES.map(({ title, text }) => (
            <li key={title} className="py-5 first:pt-0 last:pb-0 md:px-6 md:py-0 md:first:pl-0 md:last:pr-0 lg:px-10">
              <h3 className="text-lg leading-snug font-medium">{title}</h3>
              <p className="text-muted-foreground mt-2 text-pretty">{text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 text-center lg:mt-12">
          <Button asChild size="lg" className="h-13 w-full px-8 sm:w-auto">
            <Link to="/care-guides" prefetch="intent">
              See all care guides
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
