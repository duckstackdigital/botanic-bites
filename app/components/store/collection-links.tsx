import { Link, useRouteLoaderData } from "react-router";
import { ChevronRight } from "~/components/icons";
import type { StoreLayoutData } from "~/routes/store/layout";

/** Ways into the catalogue, for empty states and missing pages. */
export function CollectionLinks() {
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  const collections = layout?.collections.length ? layout.collections : [{ handle: "shop-all", title: "Shop all" }];
  return (
    <ul className="w-full divide-y border-y text-left">
      {collections.map((collection) => (
        <li key={collection.handle}>
          <Link
            to={`/collections/${collection.handle}`}
            className="flex min-h-12 items-center justify-between gap-4 underline-offset-4 hover:underline"
          >
            {collection.title}
            <ChevronRight className="text-muted-foreground size-4" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
