import { Outlet } from "react-router";
import { SiteFooter } from "~/components/store/site-footer";
import { SiteHeader } from "~/components/store/site-header";
import { getCartCount } from "~/lib/cart.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";
import { getPublicSettings } from "~/lib/settings.server";
import type { Route } from "./+types/layout";

export async function loader({ request, context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { db } = context.get(sessionContext);
  const [settings, cartCount, collections, delivery] = await Promise.all([
    getPublicSettings(env),
    getCartCount(request, env),
    db.from("collections").select("handle, title").eq("is_published", true).order("position").order("title"),
    db.from("shipping_methods").select("kind, price_cents, free_over_cents").eq("is_active", true).order("position"),
  ]);
  return { settings, cartCount, collections: collections.data ?? [], delivery: delivery.data ?? [] };
}

export type StoreLayoutData = Awaited<ReturnType<typeof loader>>;

export default function StoreLayout({ loaderData }: Route.ComponentProps) {
  const { settings, cartCount, collections, delivery } = loaderData;
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#content"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      {settings.announcement && (
        <p className="bg-primary text-primary-foreground px-4 py-2 text-center text-sm">{settings.announcement}</p>
      )}
      <SiteHeader storeName={settings.store_name} cartCount={cartCount} collections={collections} />
      <main id="content" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter settings={settings} collections={collections} delivery={delivery} />
    </div>
  );
}
