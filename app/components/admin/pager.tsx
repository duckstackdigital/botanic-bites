import { Link, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight } from "~/components/icons";
import { Button } from "~/components/ui/button";

export function Pager({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const [params] = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;

  const to = (target: number) => {
    const next = new URLSearchParams(params);
    if (target > 1) next.set("page", String(target));
    else next.delete("page");
    return `?${next}`;
  };
  const step = (target: number, label: string, icon: React.ReactNode) =>
    target >= 1 && target <= pages ? (
      <Button asChild variant="outline" size="icon">
        <Link to={to(target)} aria-label={label}>
          {icon}
        </Link>
      </Button>
    ) : (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {icon}
      </Button>
    );

  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-4 print:hidden">
      <p className="text-muted-foreground text-sm tabular-nums">
        {total === 0 ? "No results" : `Page ${Math.min(page, pages)} of ${pages}, ${total} in total`}
      </p>
      <div className="flex gap-2">
        {step(Math.min(page - 1, pages), "Previous page", <ChevronLeft aria-hidden />)}
        {step(page + 1, "Next page", <ChevronRight aria-hidden />)}
      </div>
    </nav>
  );
}
