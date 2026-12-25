/**
 * Main buttons get an icon chosen from their label, unless they already hold an icon or a spinner.
 * Secondary buttons are words only.
 */
import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";
import * as icons from "./icons";

/** First match wins, so the specific phrases come before the single words. */
const RULES: [RegExp, icons.LucideIcon][] = [
  [/^(go )?back|^previous|keep (it|editing)|leave without/, icons.ArrowLeft],
  [/check ?out|^pay|payfast|place order|finish paying|go to your cart|add to cart/, icons.ShoppingCart],
  [/search/, icons.Search],
  [/care guide/, icons.Book],
  [/shop|plant/, icons.ShoppingBag],
  [/track|parcel|shipping|method/, icons.Truck],
  [/sign out/, icons.ExternalLink],
  [/password|sign in|confirm|code/, icons.Lock],
  [/account|team|customer|admin/, icons.User],
  [/email|send|sign up|\bsubscribe\b|test/, icons.Send],
  [/contact|ask us|message/, icons.MessagesSquare],
  [/delete|remove|cancel|unsubscribe|unschedule/, icons.X],
  [/^add|^new|^create/, icons.Plus],
  [/save|apply|done|mark|publish|set to/, icons.Check],
  [/retry|try again|reopen|resume/, icons.Redo2],
  [/refund/, icons.Banknote],
  [/edit|fix|hide|setting|option/, icons.Pencil],
  [/order/, icons.PackageCheck],
];

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "";
}

/** Text, spans and fragments only. Any other element is taken to be an icon already. */
function isPlainText(node: ReactNode): boolean {
  return Children.toArray(node).every(
    (child) =>
      !isValidElement<{ children?: ReactNode }>(child) ||
      ((child.type === "span" || child.type === Fragment) && isPlainText(child.props.children)),
  );
}

function iconFor(label: string) {
  const text = label.trim().toLowerCase();
  if (!text) return null;
  const Icon = RULES.find(([pattern]) => pattern.test(text))?.[1] ?? icons.ArrowRight;
  return <Icon key="button-icon" />;
}

const ICONS = new Set<unknown>(Object.values(icons));
/** These say what a press does (open a list, remove a chip), so quiet buttons keep them. */
const INDICATORS = new Set<unknown>([icons.ChevronDown, icons.ChevronUp, icons.X]);
const MAIN = new Set(["default", "destructive"]);

/** Drops decorative icons from a button that still has words to show without them. */
function withoutIcons(children: ReactNode): ReactNode {
  if (!textOf(children).trim()) return children;
  return Children.toArray(children).filter(
    (child) => !isValidElement(child) || !ICONS.has(child.type) || INDICATORS.has(child.type),
  );
}

export function withButtonIcon(children: ReactNode, asChild: boolean, variant: string): ReactNode {
  if (!MAIN.has(variant)) {
    if (!asChild) return withoutIcons(children);
    if (!isValidElement<{ children?: ReactNode }>(children)) return children;
    const link = children as ReactElement<{ children?: ReactNode }>;
    return cloneElement(link, undefined, withoutIcons(link.props.children));
  }
  // With asChild the only child is the link itself, and the icon belongs inside it.
  if (asChild) {
    if (!isValidElement<{ children?: ReactNode }>(children)) return children;
    const inner = children.props.children;
    if (!isPlainText(inner)) return children;
    return cloneElement(children as ReactElement<{ children?: ReactNode }>, undefined, iconFor(textOf(inner)), inner);
  }
  if (!isPlainText(children)) return children;
  return (
    <>
      {iconFor(textOf(children))}
      {children}
    </>
  );
}
