import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Boxes,
  Ellipsis,
  ExternalLink,
  FileText,
  FolderOpen,
  House,
  Inbox,
  type LucideIcon,
  Mail,
  MessageSquare,
  Package,
  Percent,
  Send,
  Settings,
  Tag,
  Users,
  Workflow,
} from "~/components/icons";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "~/components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";

export type NavCounts = { orders: number; messages: number };

type Item = { to: string; label: string; icon: LucideIcon; count?: keyof NavCounts; exact?: boolean };

const HOME: Item = { to: "/admin", label: "Home", icon: House, exact: true };
const ORDERS: Item = { to: "/admin/orders", label: "Orders", icon: Package, count: "orders" };
const PRODUCTS: Item = { to: "/admin/products", label: "Products", icon: Tag };
const STOCK: Item = { to: "/admin/inventory", label: "Stock", icon: Boxes };
const CAMPAIGNS: Item = { to: "/admin/mailroom", label: "Campaigns", icon: Mail };

const GROUPS: { label?: string; items: Item[] }[] = [
  { items: [HOME, ORDERS] },
  {
    label: "Products",
    items: [
      PRODUCTS,
      { to: "/admin/collections", label: "Collections", icon: FolderOpen },
      STOCK,
      { to: "/admin/discounts", label: "Discounts", icon: Percent },
    ],
  },
  {
    label: "Customers",
    items: [
      { to: "/admin/customers", label: "Customers", icon: Users },
      { to: "/admin/messages", label: "Messages", icon: MessageSquare, count: "messages" },
    ],
  },
  {
    label: "Mailroom",
    items: [
      CAMPAIGNS,
      { to: "/admin/mailroom/subscribers", label: "Subscribers", icon: Inbox },
      { to: "/admin/mailroom/automations", label: "Automations", icon: Workflow },
      { to: "/admin/mailroom/sent", label: "Sent", icon: Send },
    ],
  },
  {
    items: [
      { to: "/admin/content", label: "Content", icon: FileText },
      { to: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

function isActive(item: Item, pathname: string) {
  if (item.exact) return pathname === item.to || pathname === `${item.to}/`;
  // Campaigns lives at the mailroom root, so its siblings must not light it up.
  if (item.to === CAMPAIGNS.to) return pathname === item.to || pathname.startsWith(`${item.to}/campaigns`);
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function AdminSidebar({ counts }: { counts: NavCounts }) {
  const { pathname } = useLocation();
  return (
    <Sidebar className="print:hidden">
      <SidebarHeader className="px-4 py-4">
        <Link to="/admin" className="font-heading text-lg font-medium">
          Botanic Bites
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Admin">
          {GROUPS.map((group) => (
            <SidebarGroup key={group.items[0].to} className="py-1">
              {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const active = isActive(item, pathname);
                    const count = item.count ? counts[item.count] : 0;
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton asChild isActive={active} className="h-9">
                          <Link to={item.to} prefetch="intent" aria-current={active ? "page" : undefined}>
                            <item.icon className="text-brand" aria-hidden />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                        {count > 0 && <SidebarMenuBadge className="top-2">{count}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/">
                <ExternalLink aria-hidden />
                <span>View shop</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

const TABS = [ORDERS, PRODUCTS, STOCK, { ...CAMPAIGNS, to: "/admin/mailroom", label: "Mailroom" }];

const tabClass = (active: boolean) =>
  cn(
    "relative flex h-16 w-full flex-col items-center justify-center gap-1 text-xs",
    active ? "text-foreground font-bold" : "text-muted-foreground",
  );

function Count({ value, label }: { value: number; label: string }) {
  if (value <= 0) return null;
  return (
    <span className="bg-primary text-primary-foreground absolute top-1 left-1/2 ml-2.5 min-w-5 rounded-full px-1 text-center text-xs leading-5 tabular-nums">
      {value > 99 ? "99+" : value}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/** Thumb-reach navigation on phones. */
export function AdminTabBar({ counts }: { counts: NavCounts }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: close the sheet whenever the page changes
  useEffect(() => setOpen(false), [pathname]);

  // Mailroom covers every mailroom page on the phone bar, not only campaigns.
  const tabActive = (item: Item) =>
    item.to === CAMPAIGNS.to ? pathname.startsWith(item.to) : isActive(item, pathname);
  const moreActive = !TABS.some(tabActive);

  return (
    <nav
      aria-label="Admin"
      className="bg-card fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {TABS.map((item) => (
          <li key={item.label}>
            <Link
              to={item.to}
              className={tabClass(tabActive(item))}
              aria-current={tabActive(item) ? "page" : undefined}
            >
              <item.icon className="text-brand size-5" aria-hidden />
              {item.label}
              {item.count && <Count value={counts[item.count]} label="to pack" />}
            </Link>
          </li>
        ))}
        <li>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className={tabClass(moreActive)}>
              <Ellipsis className="size-5" aria-hidden />
              More
              <Count value={counts.messages} label="open messages" />
            </SheetTrigger>
            <SheetContent
              side="bottom"
              aria-describedby={undefined}
              className="max-h-[85svh] gap-0 overflow-y-auto rounded-t-xl pb-[env(safe-area-inset-bottom)]"
            >
              <SheetHeader>
                <SheetTitle>More</SheetTitle>
              </SheetHeader>
              <div className="grid gap-3 px-4 pb-4">
                {GROUPS.map((group) => {
                  // The mailroom pages link to each other, under the Mailroom tab.
                  const items = group.items.filter(
                    (item) => !item.to.startsWith(CAMPAIGNS.to) && !TABS.some((tab) => tab.to === item.to),
                  );
                  if (items.length === 0) return null;
                  return (
                    <ul key={group.items[0].to} className="bg-card divide-y rounded-lg border">
                      {items.map((item) => (
                        <li key={item.to}>
                          <Link
                            to={item.to}
                            onClick={() => setOpen(false)}
                            aria-current={isActive(item, pathname) ? "page" : undefined}
                            className="flex min-h-12 items-center gap-3 px-4 aria-[current=page]:font-bold"
                          >
                            <item.icon className="text-muted-foreground size-5" aria-hidden />
                            {item.label}
                            {item.count && counts[item.count] > 0 && (
                              <span className="text-muted-foreground ml-auto tabular-nums">{counts[item.count]}</span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  );
                })}
                <Link to="/" className="flex min-h-12 items-center gap-3 px-4">
                  <ExternalLink className="text-muted-foreground size-5" aria-hidden />
                  View shop
                </Link>
              </div>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
