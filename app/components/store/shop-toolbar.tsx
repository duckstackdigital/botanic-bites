import { useEffect, useRef } from "react";
import { Form, useSubmit } from "react-router";
import { Dropdown, DropdownOption } from "~/components/dropdown";
import { ChevronDown, Search, X } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { pluralise } from "~/lib/format";

export const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price, low to high" },
  { value: "price-desc", label: "Price, high to low" },
] as const;
export type Sort = (typeof SORTS)[number]["value"];

export type Filters = { q: string; types: string[]; from: string; to: string; sort: Sort };

type Props = Filters & {
  /** The collection being looked at, "shop-all" for the whole shop. */
  handle: string;
  typeOptions: { handle: string; title: string }[];
  total: number;
};

/** The shop's search box, filters and sort order. One GET form, so the address always says what is showing. */
export function ShopToolbar({ handle, typeOptions, total, q, types, from, to, sort }: Props) {
  const submit = useSubmit();
  const form = useRef<HTMLFormElement>(null);
  useCloseMenus(form);

  // Keeps the controls matching the address after back and forward, without remounting them and losing focus.
  useEffect(() => {
    for (const field of form.current?.elements ?? []) {
      if (!(field instanceof HTMLInputElement)) continue;
      if (field.name === "type") field.checked = types.includes(field.value);
      if (field.name === "q") field.value = q;
      if (field.name === "price_from") field.value = from;
      if (field.name === "price_to") field.value = to;
    }
  }, [q, types, from, to]);

  // The dropdown hands over its new value before the form holds it, so it comes in as an argument.
  const apply = (order?: string) => {
    if (!form.current) return;
    const fields = new FormData(form.current);
    const query = new URLSearchParams();
    for (const name of ["q", "price_from", "price_to", "sort"]) {
      const value = String((name === "sort" && order) || (fields.get(name) ?? "")).trim();
      if (value && value !== "featured") query.set(name, value);
    }
    const chosen = fields.getAll("type").map(String);
    // A collection page keeps its own address while its plant is the only one ticked.
    const own = handle !== "shop-all" && chosen.length === 1 && chosen[0] === handle;
    if (!own) for (const type of chosen) query.append("type", type);
    submit(query, { action: `/collections/${own ? handle : "shop-all"}`, preventScrollReset: true });
  };

  return (
    <Form
      ref={form}
      method="get"
      action="/collections/shop-all"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      // Ticks apply at once. Typed fields wait for Enter or their button.
      onChange={(event) => {
        const field: EventTarget = event.target;
        if (field instanceof HTMLInputElement && field.type === "checkbox") apply();
      }}
    >
      <search className="bg-card border-input focus-within:border-ring focus-within:ring-ring/50 mx-auto flex h-14 max-w-2xl items-center gap-1 rounded-lg border pr-1.5 pl-4 focus-within:ring-[3px]">
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          name="q"
          defaultValue={q}
          aria-label="Search the shop"
          placeholder="Search plants and supplies"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none"
        />
        {q && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear the search"
            onClick={() => {
              const input = form.current?.elements.namedItem("q");
              if (input instanceof HTMLInputElement) input.value = "";
              apply();
            }}
          >
            <X className="size-5" />
          </Button>
        )}
        <span aria-hidden="true" className="bg-border h-7 w-px" />
        <Button type="submit" variant="ghost" size="icon" className="text-brand hover:text-brand" aria-label="Search">
          <Search className="size-5" />
        </Button>
      </search>

      <div className="mt-6 mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 lg:mt-10">
        <div className="relative flex items-center gap-5">
          <span className="text-muted-foreground">Filter:</span>
          <FilterMenu label="Plant type" count={types.length}>
            <fieldset className="grid max-h-96 overflow-y-auto">
              <legend className="sr-only">Plant type</legend>
              {typeOptions.map((option) => (
                <label key={option.handle} className="hover:bg-muted flex min-h-11 items-center gap-3 rounded-md px-2">
                  <input
                    type="checkbox"
                    name="type"
                    value={option.handle}
                    defaultChecked={types.includes(option.handle)}
                    className="accent-brand size-4.5"
                  />
                  {option.title}
                </label>
              ))}
            </fieldset>
          </FilterMenu>
          <FilterMenu label="Price" count={from || to ? 1 : 0}>
            <div className="grid grid-cols-2 gap-3 p-2">
              <label htmlFor="price_from" className="grid gap-1 text-sm">
                From (R)
                <Input id="price_from" name="price_from" inputMode="decimal" defaultValue={from} placeholder="0" />
              </label>
              <label htmlFor="price_to" className="grid gap-1 text-sm">
                To (R)
                <Input id="price_to" name="price_to" inputMode="decimal" defaultValue={to} placeholder="Any" />
              </label>
              <Button type="submit" className="col-span-2">
                Apply
              </Button>
            </div>
          </FilterMenu>
        </div>
        <div className="flex flex-1 items-center justify-between gap-6 sm:flex-none">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-muted-foreground max-sm:sr-only">
              Sort by:
            </span>
            <Dropdown name="sort" value={sort} onValueChange={apply} aria-label="Sort by" className="min-w-44">
              {SORTS.map((option) => (
                <DropdownOption key={option.value} value={option.value}>
                  {option.label}
                </DropdownOption>
              ))}
            </Dropdown>
          </div>
          <p role="status" className="text-muted-foreground tabular-nums">
            {pluralise(total, "product")}
          </p>
        </div>
      </div>
      <noscript>
        <Button type="submit" variant="outline" className="mb-4">
          Apply filters
        </Button>
      </noscript>
    </Form>
  );
}

/** A dropdown that stays inside the form and opens without JavaScript. Opening one closes the other. */
function FilterMenu({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <details name="shop-filter" className="group sm:relative">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
        {label}
        {count > 0 && <span className="text-muted-foreground tabular-nums">({count})</span>}
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="bg-popover absolute top-full left-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border p-1.5 shadow-lg">
        {children}
      </div>
    </details>
  );
}

/** Closes an open filter on a press outside it, or on Escape. */
function useCloseMenus(form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const close = (event: Event) => {
      for (const menu of form.current?.querySelectorAll("details[open]") ?? []) {
        if (event instanceof KeyboardEvent) {
          if (event.key !== "Escape") continue;
          menu.querySelector("summary")?.focus();
        } else if (menu.contains(event.target as Node)) continue;
        menu.removeAttribute("open");
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [form]);
}
