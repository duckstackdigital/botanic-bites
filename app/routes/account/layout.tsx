import { Form, NavLink, Outlet } from "react-router";
import { Button } from "~/components/ui/button";
import { getUser, requireUserMiddleware } from "~/lib/auth.server";
import { sessionContext } from "~/lib/context.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/layout";

export const middleware: Route.MiddlewareFunction[] = [requireUserMiddleware];

export const meta: Route.MetaFunction = () => [
  { title: "Your account | Botanic Bites" },
  { name: "robots", content: "noindex" },
];

export async function loader({ context }: Route.LoaderArgs) {
  const user = getUser(context);
  const { data } = await context
    .get(sessionContext)
    .db.from("customers")
    .select("first_name")
    .eq("user_id", user.id)
    .maybeSingle();
  return { firstName: data?.first_name ?? "", email: user.email ?? "" };
}

const TABS = [
  { to: "/account", label: "Orders", end: true },
  { to: "/account/addresses", label: "Addresses" },
  { to: "/account/details", label: "Your details" },
];

export default function AccountLayout({ loaderData }: Route.ComponentProps) {
  return (
    <div className="container-page max-w-5xl py-8 lg:py-12">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-heading text-3xl font-medium">
            {loaderData.firstName ? `Hi, ${loaderData.firstName}` : "Your account"}
          </p>
          <p className="text-muted-foreground mt-1 truncate">{loaderData.email}</p>
        </div>
        <Form method="post" action="/logout">
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </Form>
      </div>
      <nav
        aria-label="Account"
        className="no-scrollbar -mx-4 mt-6 flex gap-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                "-mb-px border-b-2 py-3 whitespace-nowrap",
                isActive ? "border-foreground font-bold" : "text-muted-foreground border-transparent",
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-8">
        <Outlet />
      </div>
    </div>
  );
}
