import { isRouteErrorResponse, useRouteError } from "react-router";
import { CollectionLinks } from "./collection-links";
import { SearchForm } from "./search-form";

export function NotFoundView({ title = "We can't find that page" }: { title?: string }) {
  return (
    <div className="container-page flex max-w-2xl flex-col items-center gap-6 py-16 text-center">
      <h1 className="text-3xl font-medium">{title}</h1>
      <p className="text-muted-foreground">
        It may have moved or sold out for good. Search the shop or pick a collection.
      </p>
      <SearchForm />
      <CollectionLinks />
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
