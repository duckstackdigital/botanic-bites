import { Link, useRouteLoaderData } from "react-router";
import { Button } from "~/components/ui/button";
import type { StoreLayoutData } from "~/routes/store/layout";

/** Ways into the catalogue, for empty states and missing pages. */
export function CollectionLinks() {
  const layout = useRouteLoaderData<StoreLayoutData>("routes/store/layout");
  const collections = layout?.collections.length ? layout.collections : [{ handle: "shop-all", title: "Shop all" }];
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {collections.map((collection) => (
        <li key={collection.handle}>
          <Button asChild variant="outline">
            <Link to={`/collections/${collection.handle}`}>{collection.title}</Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}
