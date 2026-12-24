import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";
import { guideName } from "./guide-title";

type Guide = { handle: string; title: string; image_path: string | null };

/** Plant first, so the list can be scanned. "How to care for" is the same in every title. */
export function GuideList({ guides, headingLevel: Heading = "h3" }: { guides: Guide[]; headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {guides.map((guide) => {
        const { name, latin } = guideName(guide.title);
        return (
          <li key={guide.handle} className="group relative flex gap-4">
            <StoredImage path={guide.image_path} alt="" sizes="6rem" className="h-28 w-21 shrink-0 rounded-lg" />
            <div className="self-center">
              <Heading className="text-lg leading-snug font-medium">
                <Link
                  to={`/care-guides/${guide.handle}`}
                  className="underline-offset-4 group-hover:underline after:absolute after:inset-0"
                >
                  {name}
                </Link>
              </Heading>
              {latin && <p className="text-muted-foreground mt-0.5 text-sm italic">{latin}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
