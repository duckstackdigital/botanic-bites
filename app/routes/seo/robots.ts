import { cloudflareContext } from "~/lib/context.server";
import { absoluteUrl } from "~/lib/seo";
import type { Route } from "./+types/robots";

const PRIVATE = ["/admin", "/cart", "/checkout", "/account", "/orders", "/search"];

export function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const lines = [
    "User-agent: *",
    ...PRIVATE.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${absoluteUrl(env.SITE_URL, "/sitemap.xml")}`,
  ];
  return new Response(`${lines.join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
