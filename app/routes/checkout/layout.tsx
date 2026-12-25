import { Link, Outlet } from "react-router";
import { Lock } from "~/components/icons";
import { cloudflareContext } from "~/lib/context.server";
import { getPublicSettings } from "~/lib/settings.server";
import type { Route } from "./+types/layout";

export const meta: Route.MetaFunction = () => [
  { title: "Checkout | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export async function loader({ context }: Route.LoaderArgs) {
  return { settings: await getPublicSettings(context.get(cloudflareContext).env) };
}

/** Fewer ways out than the shop: logo, a way back to the cart, and help. */
export default function CheckoutLayout({ loaderData }: Route.ComponentProps) {
  const { settings } = loaderData;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="container-page flex h-14 items-center justify-between">
          <Link to="/" aria-label={`${settings.store_name} home`}>
            <img src="/brand/logo.png" alt="" width={240} height={240} className="size-10" />
          </Link>
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <Lock className="size-4" aria-hidden /> Secure checkout
          </p>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="text-muted-foreground container-page mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t py-6 text-sm">
        {settings.support_email && <a href={`mailto:${settings.support_email}`}>Need help? {settings.support_email}</a>}
        <Link to="/policies/refund-policy">Refunds</Link>
        <Link to="/policies/privacy-policy">Privacy</Link>
      </footer>
    </div>
  );
}
