import { Link } from "react-router";
import { NewsletterForm } from "~/components/store/newsletter-form";
import { canCollect, courierNote, type DeliveryMethod } from "~/lib/delivery";
import type { PublicSettings } from "~/lib/settings.server";

const HELP = [
  { to: "/login?next=%2Faccount", label: "Find your order" },
  { to: "/care-guides", label: "Care guides" },
  { to: "/pages/shipping-pickup-policy", label: "Shipping and pickup" },
  { to: "/policies/refund-policy", label: "Refunds and returns" },
  { to: "/pages/contact", label: "Contact" },
];

type Props = {
  settings: PublicSettings;
  collections: { handle: string; title: string }[];
  delivery: DeliveryMethod[];
};

export function SiteFooter({ settings, collections, delivery }: Props) {
  const social = Object.entries(settings.social_links).filter(([, url]) => url);
  return (
    <footer className="bg-card text-card-foreground mt-20 border-t">
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.6fr_1fr_1fr_1.2fr] lg:py-16">
        <section className="col-span-2 lg:col-span-1 lg:pr-8">
          <h2 className="text-xl font-medium">New plants, before they sell out</h2>
          <p className="mt-2 mb-4 max-w-sm opacity-80">
            Restocks and care tips by email. Unsubscribe whenever you like.
          </p>
          <NewsletterForm />
        </section>
        <FooterLinks
          title="Shop"
          links={collections.map((c) => ({ to: `/collections/${c.handle}`, label: c.title }))}
        />
        <FooterLinks title="Help" links={HELP} />
        <section className="col-span-2 text-sm lg:col-span-1">
          <h2 className="font-sans font-bold">Delivery and collection</h2>
          <p className="mt-3 opacity-80">
            {courierNote(delivery)} {settings.dispatch_note}
          </p>
          {canCollect(delivery) && settings.pickup_address && (
            <address className="mt-3 not-italic opacity-80">
              Collect for free from {settings.pickup_name || "us"}
              <br />
              {settings.pickup_address}
              <br />
              {settings.pickup_hours}
            </address>
          )}
          {settings.support_email && (
            <p className="mt-4">
              <a href={`mailto:${settings.support_email}`} className="underline underline-offset-4">
                {settings.support_email}
              </a>
            </p>
          )}
          {social.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-4">
              {social.map(([name, url]) => (
                <li key={name}>
                  <a href={url} rel="noreferrer" target="_blank" className="capitalize underline underline-offset-4">
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="container-page flex flex-wrap gap-x-6 gap-y-2 border-t py-6 text-sm opacity-80">
        <span>
          © {new Date().getFullYear()} {settings.store_name}
        </span>
        <Link to="/policies/privacy-policy">Privacy</Link>
        <Link to="/policies/terms-of-service">Terms</Link>
        <span className="sm:ml-auto">
          <a href="https://github.com/480-Design/Solar-Icon-Set" rel="noreferrer" target="_blank">
            Solar icons by 480 Design
          </a>
          ,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer" target="_blank">
            CC BY 4.0, adapted
          </a>
        </span>
      </div>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <nav aria-label={title} className="text-sm">
      <h2 className="font-sans font-bold">{title}</h2>
      <ul className="mt-2">
        {links.map((link) => (
          <li key={link.to}>
            <Link
              to={link.to}
              className="flex min-h-11 items-center opacity-80 hover:underline hover:opacity-100 lg:min-h-9"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
