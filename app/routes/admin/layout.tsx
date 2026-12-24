import { Outlet, useNavigation } from "react-router";
import { AdminSidebar, AdminTabBar } from "~/components/admin/admin-nav";
import { SidebarInset, SidebarProvider } from "~/components/ui/sidebar";
import { requireStaffMiddleware } from "~/lib/auth.server";
import { sessionContext } from "~/lib/context.server";
import { cn } from "~/lib/utils";
import type { Route } from "./+types/layout";

export const middleware: Route.MiddlewareFunction[] = [requireStaffMiddleware];

export function meta() {
  return [{ title: "Admin | Botanic Bites" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const [orders, messages] = await Promise.all([
    db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("payment_status", ["paid", "partially_refunded"])
      .eq("fulfilment_status", "unfulfilled")
      .is("cancelled_at", null),
    db.from("contact_messages").select("id", { count: "exact", head: true }).is("handled_at", null),
  ]);
  return { counts: { orders: orders.count ?? 0, messages: messages.count ?? 0 } };
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  const { counts } = loaderData;
  const loading = useNavigation().state === "loading";
  return (
    <SidebarProvider>
      {/* Rendered here (React hoists it) so pages with their own meta() cannot drop it. */}
      <meta name="robots" content="noindex, nofollow" />
      {/* The short delay keeps fast pages from flashing. */}
      <div
        aria-hidden
        className={cn(
          "bg-brand fixed inset-x-0 top-0 z-50 h-0.5 opacity-0 transition-opacity duration-150 print:hidden",
          loading && "opacity-100 delay-150 motion-safe:animate-pulse",
        )}
      />
      <AdminSidebar counts={counts} />
      <SidebarInset className="min-w-0">
        <div
          aria-busy={loading}
          className={cn(
            "mx-auto w-full max-w-6xl px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] transition-opacity duration-150 sm:px-6 md:pt-6 md:pb-10 lg:px-8 print:max-w-none print:p-0",
            loading && "opacity-60 delay-150",
          )}
        >
          <Outlet />
        </div>
      </SidebarInset>
      <AdminTabBar counts={counts} />
    </SidebarProvider>
  );
}
