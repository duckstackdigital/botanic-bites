import { Link, useLocation } from "react-router";
import { cn } from "~/lib/utils";

const PAGES = [
  { to: "/admin/mailroom", label: "Campaigns" },
  { to: "/admin/mailroom/subscribers", label: "Subscribers" },
  { to: "/admin/mailroom/automations", label: "Automations" },
  { to: "/admin/mailroom/sent", label: "Sent" },
];

/** The mailroom pages side by side on phones, where there is no sidebar. */
export function MailroomNav() {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Mailroom pages"
      className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 md:hidden print:hidden"
    >
      <ul className="flex w-max min-w-full gap-1 border-b">
        {PAGES.map((page) => (
          <li key={page.to}>
            <Link
              to={page.to}
              aria-current={page.to === pathname ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-11 items-center border-b-2 border-transparent px-2.5 text-sm whitespace-nowrap",
                page.to === pathname ? "border-brand font-bold" : "text-muted-foreground",
              )}
            >
              {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
