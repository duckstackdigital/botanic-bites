/** The large icons for empty, error and confirmation screens, from the same set as the small ones. */
import { cn } from "~/lib/utils";
import * as icons from "./icons";

const SPOTS = {
  cart: icons.ShoppingCart,
  "not-found": icons.CircleHelp,
  "no-results": icons.SearchX,
  error: icons.TriangleAlert,
  "empty-box": icons.Box,
  parcel: icons.Box,
  receipt: icons.Receipt,
  book: icons.Book,
  grid: icons.Widget,
  clock: icons.Clock,
  check: icons.CircleCheck,
  cancel: icons.CircleX,
  mail: icons.Mail,
  "bell-off": icons.BellOff,
  "broken-link": icons.Unlink,
  card: icons.Card,
  refund: icons.Refund,
  truck: icons.Truck,
  store: icons.Shop,
  inbox: icons.Inbox,
  users: icons.Users,
  tag: icons.Tag,
  folder: icons.FolderOpen,
  boxes: icons.Boxes,
  page: icons.FileText,
} satisfies Record<string, icons.LucideIcon>;

export type SpotName = keyof typeof SPOTS;

export function SpotIcon({ name, className }: { name: SpotName; className?: string }) {
  const Icon = SPOTS[name];
  // Drawn large, the thinner original line is already heavy enough.
  return <Icon strokeWidth={1.5} className={cn("text-brand size-20 shrink-0", className)} />;
}
