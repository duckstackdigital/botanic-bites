import { data, redirect } from "react-router";
import { NotFoundView } from "~/components/store/not-found-view";
import type { Route } from "./+types/not-found";

/** Addresses the Shopify store used, mapped to where the content lives now. */
const REDIRECTS: [RegExp, (match: RegExpMatchArray) => string][] = [
  [/^\/blogs\/news$/, () => "/care-guides"],
  [/^\/blogs\/[^/]+\/([^/]+)$/, (m) => `/care-guides/${m[1]}`],
  [/^\/collections\/[^/]+\/products\/([^/]+)$/, (m) => `/products/${m[1]}`],
  [/^\/account\/login$/, () => "/login"],
  [/^\/account\/register$/, () => "/register"],
  [/^\/pages\/refund-policy$/, () => "/policies/refund-policy"],
];

export function loader({ url }: Route.LoaderArgs) {
  const path = url.pathname.replace(/\/+$/, "");
  for (const [pattern, target] of REDIRECTS) {
    const match = path.match(pattern);
    // Keeps ?variant= and campaign tags on old product links.
    if (match) throw redirect(`${target(match)}${url.search}`, 301);
  }
  return data(null, { status: 404 });
}

export function meta() {
  return [{ title: "Page not found | Botanic Bites" }, { name: "robots", content: "noindex" }];
}

export default function NotFound() {
  return <NotFoundView />;
}
