import { Menu, Search, ShoppingBag, User } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "~/components/ui/sheet";
import { useRootData } from "~/hooks/use-root-data";
import { cn } from "~/lib/utils";

type Collection = { handle: string; title: string };
type Props = { storeName: string; cartCount: number; collections: Collection[] };

const NAV = [
  { to: "/collections/shop-all", label: "Shop" },
  { to: "/care-guides", label: "Care guides" },
  { to: "/pages/shipping-pickup-policy", label: "Delivery" },
  { to: "/pages/contact", label: "Contact" },
];

export function SiteHeader({ storeName, cartCount, collections }: Props) {
  const { signedIn, isStaff } = useRootData();
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/85 sticky top-0 z-40 border-b backdrop-blur">
      <div className="container-page grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 lg:h-20">
        <div className="-ml-2 flex items-center lg:ml-0">
          <MobileMenu collections={collections} signedIn={signedIn} />
          <nav aria-label="Main" className="hidden gap-7 lg:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                prefetch="intent"
                className={({ isActive }) =>
                  cn("py-2 underline-offset-8 hover:underline", isActive ? "underline" : "text-muted-foreground")
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <Link to="/" aria-label={`${storeName} home`}>
          <img src="/brand/logo.png" alt="" width={240} height={240} className="size-12 lg:size-16" />
        </Link>
        <div className="-mr-2 flex items-center justify-end">
          {isStaff && (
            <Button asChild variant="outline" size="sm" className="mr-2 hidden sm:inline-flex">
              <Link to="/admin">Admin</Link>
            </Button>
          )}
          <Button asChild variant="ghost" size="icon" className="size-11">
            <Link to="/search" aria-label="Search">
              <Search className="size-5" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="hidden size-11 sm:inline-flex">
            <Link to={signedIn ? "/account" : "/login"} aria-label={signedIn ? "Your account" : "Sign in"}>
              <User className="size-5" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="relative size-11">
            <Link to="/cart" aria-label={cartCount ? `Cart, ${cartCount} items` : "Cart, empty"}>
              <ShoppingBag className="size-5" />
              {cartCount > 0 && (
                <span
                  aria-hidden
                  className="bg-brand text-brand-foreground absolute top-1 right-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums"
                >
                  {cartCount}
                </span>
              )}
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function MobileMenu({ collections, signedIn }: { collections: Collection[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const links = [
    ...NAV.slice(1),
    { to: signedIn ? "/account" : "/login", label: signedIn ? "Your account" : "Sign in or register" },
  ];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Open menu">
          <Menu className="size-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[86vw] max-w-sm gap-0 overflow-y-auto">
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg font-medium">Shop</SheetTitle>
          <SheetDescription className="sr-only">Plant collections and store pages</SheetDescription>
        </SheetHeader>
        <nav aria-label="Menu" className="flex flex-col p-4">
          {collections.map((collection) => (
            <SheetClose asChild key={collection.handle}>
              <Link to={`/collections/${collection.handle}`} className="font-heading py-2.5 text-xl">
                {collection.title}
              </Link>
            </SheetClose>
          ))}
          <div className="mt-4 flex flex-col border-t pt-4">
            {links.map((link) => (
              <SheetClose asChild key={link.to}>
                <Link to={link.to} className="text-muted-foreground py-2.5">
                  {link.label}
                </Link>
              </SheetClose>
            ))}
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
