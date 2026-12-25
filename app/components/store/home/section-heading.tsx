import { Link } from "react-router";
import { ArrowRight } from "~/components/icons";

type Props = {
  title: string;
  text?: string;
  /** `about` finishes "See all" for screen readers. */
  link?: { to: string; about: string };
};

export function SectionHeading({ title, text, link }: Props) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 lg:mb-10">
      <div>
        <h2 className="text-3xl font-medium lg:text-4xl">{title}</h2>
        {text && <p className="text-muted-foreground mt-3 max-w-xl text-lg text-pretty">{text}</p>}
      </div>
      {link && (
        <Link
          to={link.to}
          className="text-brand inline-flex min-h-11 shrink-0 items-center gap-1.5 font-bold underline-offset-4 hover:underline"
        >
          See all<span className="sr-only"> {link.about}</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
