import type { MouseEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { cn } from "~/lib/utils";

export type DataColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Shown as the row's title on phones, and carries the link. */
  primary?: boolean;
  align?: "right";
};

type Props<T> = {
  rows: T[];
  rowKey: (row: T) => string;
  href?: (row: T) => string;
  columns: DataColumn<T>[];
  empty: ReactNode;
};

// Buttons and links inside a row keep working instead of opening the row.
const INTERACTIVE = "a,button,input,select,textarea,label,[role=checkbox],[role=switch],[role=menuitem]";

/** A table from md up; stacked, tappable rows on phones. */
export function DataList<T>({ rows, rowKey, href, columns, empty }: Props<T>) {
  const navigate = useNavigate();
  if (rows.length === 0) return <>{empty}</>;

  const primary = columns.find((column) => column.primary) ?? columns[0];
  const rest = columns.filter((column) => column !== primary);

  const openRow = (event: MouseEvent, row: T) => {
    if (!href || (event.target as HTMLElement).closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    navigate(href(row));
  };

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <ul className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className={cn("relative px-4 py-3", href && "active:bg-muted")}>
            <div className="font-medium break-words">
              {href ? (
                // The stretched pseudo-element makes the whole row the touch target.
                <Link to={href(row)} className="block after:absolute after:inset-0">
                  {primary.cell(row)}
                </Link>
              ) : (
                primary.cell(row)
              )}
            </div>
            {rest.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {rest.map((column) => (
                  <div key={column.header} className="min-w-0">
                    <dt className="text-muted-foreground text-xs">{column.header || <span>&nbsp;</span>}</dt>
                    <dd className="break-words [&_a]:relative [&_a]:z-10 [&_button]:relative [&_button]:z-10">
                      {column.cell(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>

      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead
                  key={column.header}
                  className={cn("px-4", column.align === "right" && "text-right", column.className)}
                >
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)} className={cn(href && "cursor-pointer")} onClick={(e) => openRow(e, row)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.header}
                    className={cn(
                      "px-4 py-3 whitespace-normal",
                      column.align === "right" && "text-right tabular-nums",
                      column.className,
                    )}
                  >
                    {href && column === primary ? (
                      <Link to={href(row)} className="font-medium hover:underline">
                        {column.cell(row)}
                      </Link>
                    ) : (
                      column.cell(row)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
