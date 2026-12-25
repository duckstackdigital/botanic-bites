import { type ReactNode, useEffect, useRef } from "react";
import { Form, Link, useSearchParams } from "react-router";
import { Search } from "~/components/icons";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

type Props = {
  placeholder: string;
  /** The first tab is the one shown when the URL names none. */
  tabs?: { value: string; label: string; count?: number }[];
  tabParam?: string;
  children?: ReactNode;
};

export function ListToolbar({ placeholder, tabs, tabParam = "status", children }: Props) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const active = params.get(tabParam) ?? tabs?.[0]?.value;
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Follow back/forward navigation without overwriting what is being typed.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = query;
  }, [query]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (value: string) => {
    clearTimeout(timer.current);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value.trim()) next.set("q", value.trim());
        else next.delete("q");
        next.delete("page");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  const tabLink = (value: string) => {
    const next = new URLSearchParams(params);
    next.set(tabParam, value);
    next.delete("page");
    return `?${next}`;
  };

  return (
    <div className="mb-4 grid gap-3 print:hidden">
      {tabs && (
        <nav aria-label="Filter" className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="flex w-max min-w-full gap-1 border-b">
            {tabs.map((tab) => (
              <li key={tab.value}>
                <Link
                  to={tabLink(tab.value)}
                  preventScrollReset
                  aria-current={tab.value === active ? "page" : undefined}
                  className={cn(
                    "-mb-px flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm whitespace-nowrap",
                    tab.value === active ? "border-brand font-bold" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                  {tab.count !== undefined && <span className="tabular-nums">{tab.count}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Form
          method="get"
          role="search"
          className="relative flex-1 sm:max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            search(input.current?.value ?? "");
          }}
        >
          {[...params]
            .filter(([key]) => key !== "q" && key !== "page")
            .map(([key, value]) => (
              <input key={`${key}=${value}`} type="hidden" name={key} value={value} />
            ))}
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            ref={input}
            type="search"
            name="q"
            defaultValue={query}
            placeholder={placeholder}
            aria-label={placeholder}
            enterKeyHint="search"
            className="pl-9"
            onChange={(event) => {
              const { value } = event.target;
              clearTimeout(timer.current);
              timer.current = setTimeout(() => search(value), 350);
            }}
          />
        </Form>
        {children}
      </div>
    </div>
  );
}
