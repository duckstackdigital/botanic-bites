import { isRouteErrorResponse, useLocation, useRouteError } from "react-router";
import { SpotIcon } from "~/components/spot-icon";
import { CollectionLinks } from "./collection-links";
import { SearchForm } from "./search-form";

/** "/products/venus-flytrap-red-dragon" becomes "venus flytrap red dragon", a fair guess at what they wanted. */
const wordsIn = (pathname: string) => (pathname.split("/").filter(Boolean).pop() ?? "").replace(/[-_]+/g, " ");

export function NotFoundView({ title = "We can't find that page" }: { title?: string }) {
  const { pathname } = useLocation();
  return (
    <div className="container-page py-12">
      <div className="grid max-w-md gap-5">
        <SpotIcon name="not-found" />
        <h1 className="text-3xl font-medium">{title}</h1>
        <p className="text-muted-foreground">
          It may have moved or sold out for good. Search the shop or pick a collection.
        </p>
        <SearchForm defaultValue={wordsIn(pathname)} />
        <CollectionLinks />
      </div>
    </div>
  );
}

/** Keeps the store header and footer around a missing product, collection or page. */
export function StoreErrorBoundary() {
  const error = useRouteError();
  // Anything other than a missing record belongs to the root error page.
  if (!isRouteErrorResponse(error) || error.status !== 404) throw error;
  return <NotFoundView />;
}
