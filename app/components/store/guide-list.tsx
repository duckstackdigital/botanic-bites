import { Link } from "react-router";
import { StoredImage } from "~/components/stored-image";

type Guide = { handle: string; title: string; excerpt: string; image_path: string | null };

/** Rows on phones, three columns from tablet up. */
export function GuideList({ guides, headingLevel: Heading = "h3" }: { guides: Guide[]; headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid gap-x-6 gap-y-6 md:grid-cols-3 md:gap-y-10">
      {guides.map((guide) => (
        <li key={guide.handle} className="group relative flex gap-4 md:flex-col">
          <StoredImage
            path={guide.image_path}
            alt=""
            sizes="(min-width: 48rem) 30vw, 6rem"
            className="size-24 shrink-0 rounded-lg md:aspect-[4/3] md:size-auto md:w-full"
          />
          <div>
            <Heading className="text-lg leading-snug font-medium">
              <Link
                to={`/care-guides/${guide.handle}`}
                className="underline-offset-4 group-hover:underline after:absolute after:inset-0"
              >
                {guide.title}
              </Link>
            </Heading>
            {guide.excerpt && <p className="text-muted-foreground mt-1 line-clamp-3 text-sm">{guide.excerpt}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
