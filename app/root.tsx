import headingFont from "@fontsource/poppins/files/poppins-latin-500-normal.woff2?url";
import bodyFont from "@fontsource/quattrocento-sans/files/quattrocento-sans-latin-400-normal.woff2?url";
import {
  data,
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteError,
} from "react-router";
import { SpotIcon } from "~/components/spot-icon";
import type { Route } from "./+types/root";
import "./app.css";
import { Button } from "~/components/ui/button";
import { Toaster } from "~/components/ui/sonner";
import { sessionMiddleware } from "~/lib/auth.server";
import { cloudflareContext, sessionContext } from "~/lib/context.server";

export const middleware: Route.MiddlewareFunction[] = [sessionMiddleware];

const preloadFont = (href: string) =>
  ({ rel: "preload", as: "font", type: "font/woff2", crossOrigin: "anonymous", href }) as const;

export const links: Route.LinksFunction = () => [
  preloadFont(bodyFont),
  preloadFont(headingFont),
  { rel: "icon", href: "/favicon.png", type: "image/png" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

/** Values every page may need. Nothing secret belongs here. */
export function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  const { user, staffRole } = context.get(sessionContext);
  return data({
    siteUrl: env.SITE_URL,
    images: {
      mediaUrl: `${env.SUPABASE_URL}/storage/v1/object/public/media`,
      transforms: env.IMAGE_TRANSFORMS === "on",
    },
    signedIn: Boolean(user),
    isStaff: Boolean(staffRole),
  });
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#ffffff" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-svh">
        {children}
        {/* Below the header, so it never covers the cart count or a page title. */}
        <Toaster
          position="top-center"
          offset={{ top: 68 }}
          mobileOffset={{ top: 64 }}
          toastOptions={{
            classNames: {
              title: "text-base! font-normal!",
              actionButton: "min-h-11! px-4! text-base! bg-primary! text-primary-foreground!",
            },
          }}
        />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="container-page flex min-h-svh flex-col items-start justify-center gap-4 py-16">
      <SpotIcon name={notFound ? "not-found" : "error"} />
      <h1 className="text-3xl font-medium">{notFound ? "We can't find that page" : "Something went wrong"}</h1>
      <p className="text-muted-foreground max-w-prose">
        {notFound
          ? "It may have moved, or the link may be out of date."
          : isRouteErrorResponse(error) && typeof error.data === "string" && error.status < 500
            ? error.data
            : "The page didn't load. Please try again in a moment."}
      </p>
      {import.meta.env.DEV && error instanceof Error && (
        <pre className="bg-muted max-w-full overflow-x-auto rounded-md p-4 text-xs">{error.stack}</pre>
      )}
      <Button asChild>
        <Link to="/">Go to the shop</Link>
      </Button>
    </main>
  );
}
