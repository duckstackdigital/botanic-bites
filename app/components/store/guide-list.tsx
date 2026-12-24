import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { cn } from "~/lib/utils";
import { guideName } from "./guide-title";
import { PlantArt } from "./plant-art";
import type { PlantArtName } from "./plant-kinds";

type Guide = {
  handle: string;
  title: string;
  excerpt: string;
  image_path: string | null;
  art: PlantArtName | null;
};

type Props = { guides: Guide[]; headingLevel?: "h2" | "h3" };

/** Plant first, so the list can be scanned. "How to care for" is the same in every title. */
export function GuideList({ guides, headingLevel = "h3" }: Props) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
      {guides.map((guide) => (
        <li key={guide.handle}>
          <GuideCard guide={guide} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

type ItemProps = { guide: Guide; headingLevel: "h2" | "h3" };

function GuideCard({ guide, headingLevel: Heading }: ItemProps) {
  const { name, latin } = guideName(guide.title);
  return (
    <article className="group bg-card shadow-card relative flex h-full overflow-hidden rounded-2xl sm:flex-col">
      <Picture guide={guide} className="w-32 shrink-0 sm:aspect-[4/3] sm:w-full" artClassName="w-24 sm:w-[52%]" />
      <div className="p-4 max-sm:self-center lg:p-5">
        <Heading className="text-lg leading-snug font-medium">
          <GuideLink handle={guide.handle}>{name}</GuideLink>
        </Heading>
        {latin && <p className="text-muted-foreground text-sm italic">{latin}</p>}
      </div>
    </article>
  );
}

function GuideLink({ handle, children }: { handle: string; children: React.ReactNode }) {
  return (
    <Link
      to={`/care-guides/${handle}`}
      prefetch="intent"
      className="underline-offset-4 group-hover:underline after:absolute after:inset-0"
    >
      {children}
    </Link>
  );
}

/** A picture uploaded in the admin wins over the drawing. */
function Picture({ guide, className, artClassName }: { guide: Guide; className: string; artClassName: string }) {
  if (!guide.art) return <StoredImage path={guide.image_path} alt="" sizes="20rem" className={className} />;
  return (
    <div className={cn("grid place-items-center", className)}>
      <PlantArt name={guide.art} className={cn("aspect-square", artClassName)} />
    </div>
  );
}
