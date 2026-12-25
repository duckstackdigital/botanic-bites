import { useState } from "react";
import { Link, NavLink } from "react-router";
import { Menu, Search, ShoppingCart, User, X } from "~/components/icons";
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
import { pluralise } from "~/lib/format";
import { cn } from "~/lib/utils";
import { isAllCollection } from "./matching";
import { OnChange } from "./on-change";

type Collection = { handle: string; title: string };
type Props = { storeName: string; cartCount: number; collections: Collection[] };

const NAV = [
  { to: "/", label: "Home" },
  { to: "/collections/shop-all", label: "Shop" },
  { to: "/care-guides", label: "Care guides" },
  { to: "/pages/shipping-pickup-policy", label: "Delivery" },
  { to: "/pages/contact", label: "Contact" },
];

export function SiteHeader({ storeName, cartCount, collections }: Props) {
  const { signedIn, isStaff } = useRootData();
  return (
    <header className="site-header bg-card sticky top-0 z-40 border-b">
      <div className="container-page grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="-ml-2 flex items-center lg:ml-0">
          <MobileMenu collections={collections} signedIn={signedIn} />
          <nav aria-label="Main" className="hidden gap-7 lg:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                prefetch="intent"
                className={({ isActive }) =>
                  cn(
                    "decoration-brand py-2 decoration-2 underline-offset-8 hover:underline",
                    isActive ? "underline" : "text-muted-foreground",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <Link to="/" aria-label={`${storeName} home`}>
          <img src="/brand/logo.png" alt="" width={240} height={240} className="size-10" />
        </Link>
        <div className="-mr-2 flex items-center justify-end">
          {isStaff && (
            <Button asChild variant="outline" size="sm" className="mr-2 hidden sm:inline-flex">
              <Link to="/admin">Admin</Link>
            </Button>
          )}
          <Button asChild variant="ghost" size="icon" className="text-brand hover:text-brand size-11">
            <Link to="/search" aria-label="Search">
              <Search className="size-4.5" />
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="text-brand hover:text-brand hidden size-11 sm:inline-flex"
          >
            <Link to={signedIn ? "/account" : "/login"} aria-label={signedIn ? "Your account" : "Sign in"}>
              <User className="size-5" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="text-brand hover:text-brand relative size-11">
            <Link to="/cart" aria-label={cartCount ? `Cart, ${pluralise(cartCount, "item")}` : "Cart, empty"}>
              <ShoppingCart className="size-5.5" />
              <OnChange
                value={cartCount}
                effect="zoom-in-50 duration-200"
                aria-hidden
                className={cn(
                  "bg-brand text-brand-foreground ring-card absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.6875rem] font-bold tabular-nums ring-2",
                  cartCount === 0 && "hidden",
                )}
              >
                {cartCount}
              </OnChange>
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
    ...NAV.slice(2),
    { to: signedIn ? "/account" : "/login", label: signedIn ? "Your account" : "Sign in or register" },
  ];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-brand hover:text-brand size-11 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="size-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="w-[86vw] max-w-sm gap-0 overflow-y-auto">
        <SheetHeader className="h-14 flex-row items-center justify-between border-b py-0 pr-2">
          <SheetTitle className="text-xl font-medium">Menu</SheetTitle>
          <SheetDescription className="sr-only">Plant collections and store pages</SheetDescription>
          <SheetClose asChild>
            <Button variant="ghost" size="icon" className="size-11" aria-label="Close menu">
              <X className="size-5" />
            </Button>
          </SheetClose>
        </SheetHeader>
        <nav aria-label="Menu" className="flex flex-col p-4">
          <SheetClose asChild>
            <Link to="/" className="font-heading py-2.5 text-xl">
              Home
            </Link>
          </SheetClose>
          {[
            { handle: "shop-all", title: "Shop all plants" },
            ...collections.filter((c) => !isAllCollection(c.handle)),
          ].map((collection) => (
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
