import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft } from "~/components/icons";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
};

export function PageHeader({ title, description, back, actions }: Props) {
  return (
    <header className="mb-5 print:hidden">
      {back && (
        <Link
          to={back.to}
          className="text-muted-foreground hover:text-foreground -ml-1 inline-flex min-h-11 items-center gap-1 text-sm"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h1 className="min-w-0 flex-1 basis-40 text-2xl font-medium break-words">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {description && <div className="text-muted-foreground mt-1 max-w-prose">{description}</div>}
    </header>
  );
}
