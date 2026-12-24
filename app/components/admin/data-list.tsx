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
  /**
   * Where the value goes on phones: a line of small text, a badge, the right edge, or a button at the right edge.
   * A column without one is left out there. A cell may return null when a row has nothing to show.
   */
  phone?: "meta" | "badge" | "end" | "action";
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

/** A table from md up; rows made for scanning and tapping on phones. */
export function DataList<T>({ rows, rowKey, href, columns, empty }: Props<T>) {
  const navigate = useNavigate();
  if (rows.length === 0) return <>{empty}</>;

  const primary = columns.find((column) => column.primary) ?? columns[0];
  const slot = (name: NonNullable<DataColumn<T>["phone"]>, row: T) =>
    columns
      .filter((column) => column !== primary && column.phone === name)
      .map((column) => ({ key: column.header, content: column.cell(row) }))
      .filter(({ content }) => content !== null && content !== undefined && content !== false && content !== "")
      .map(({ key, content }) => <span key={key}>{content}</span>);

  const openRow = (event: MouseEvent, row: T) => {
    if (!href || (event.target as HTMLElement).closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    navigate(href(row));
  };

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <ul className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className={cn("relative flex items-start gap-3 px-4 py-3", href && "active:bg-muted")}>
            <div className="min-w-0 flex-1">
              <div className="font-bold break-words">
                {href ? (
                  // The stretched pseudo-element makes the whole row the touch target.
                  <Link to={href(row)} className="block after:absolute after:inset-0">
                    {primary.cell(row)}
                  </Link>
                ) : (
                  primary.cell(row)
                )}
              </div>
              <p className="text-muted-foreground mt-0.5 flex flex-wrap text-sm wrap-anywhere empty:hidden [&>*+*]:before:mx-1.5 [&>*+*]:before:content-['·']">
                {slot("meta", row)}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1 empty:hidden [&>span]:contents">{slot("badge", row)}</div>
            </div>
            <div className="shrink-0 text-right tabular-nums empty:hidden">{slot("end", row)}</div>
            <div className="relative z-10 shrink-0 empty:hidden">{slot("action", row)}</div>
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
