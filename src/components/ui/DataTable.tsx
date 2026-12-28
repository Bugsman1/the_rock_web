import type { ReactNode } from "react";
import { Link, useLinkStatus } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

const tableHeadBase =
  "bg-surface-page text-ink-muted sticky top-0 z-20 px-4 py-2.5 text-[13px] font-bold whitespace-nowrap after:border-line after:absolute after:inset-x-0 after:bottom-0 after:border-b-[1.5px]";

const tableHeadClasses = `${tableHeadBase} text-start`;

const tableEndHeadClasses = `${tableHeadBase} text-end`;

const tableCellClasses = "px-4 py-2.5 text-[14px] whitespace-nowrap";

/** Cells of a table with set widths: the text wraps in its column instead of widening it. */
const wrappedCellClasses = "px-4 py-2.5 text-[14px] wrap-anywhere whitespace-normal";

const tableRowClasses = "border-line-subtle hover:bg-surface-hover h-12 border-b last:border-b-0";

type TableTotalRowProps = {
  label: string;
  value: string;
  columnsBefore: number;
  columnsAfter: number;
};

function TableTotalRow({ label, value, columnsBefore, columnsAfter }: TableTotalRowProps) {
  return (
    <tfoot>
      <tr className="border-line bg-surface-page h-12 border-t-[1.5px]">
        <td colSpan={columnsBefore} className={`${tableCellClasses} text-ink-muted font-bold`}>
          {label}
        </td>
        <td className={`${tableCellClasses} text-ink text-end font-bold`}>{value}</td>
        {columnsAfter > 0 ? <td colSpan={columnsAfter} /> : null}
      </tr>
    </tfoot>
  );
}

type ColumnAlign = "start" | "end" | "center";

export type DataColumn<Row> = {
  key: string;
  header: string;
  hideHeader?: boolean;
  align?: ColumnAlign;
  /** The column's share of the table, such as "20%". Given to every column or to none. */
  width?: string;
  className?: string;
  rowLink?: boolean;
  interactive?: boolean;
  cell: (row: Row, index: number) => ReactNode;
};

type RowLink = {
  href: string;
  label?: string;
};

type DataTableTotal = {
  label: string;
  column: string;
  value: string;
};

type DataTableProps<Row> = {
  columns: readonly DataColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  empty: string;
  rowLink?: (row: Row) => RowLink | undefined;
  total?: DataTableTotal;
  /** With set widths: the width under which the table scrolls rather than narrowing. */
  minWidth?: string;
};

const headAlign: Record<ColumnAlign, string> = {
  start: tableHeadClasses,
  end: tableEndHeadClasses,
  center: cn(tableHeadClasses, "text-center"),
};

const cellAlign: Record<ColumnAlign, string> = {
  start: "",
  end: "text-end",
  center: "text-center",
};

function RowAnchor({ link, children }: { link: RowLink; children: ReactNode }) {
  const { opensDrawer } = useLinkStatus(link.href);

  return (
    <Link
      href={link.href}
      opensDrawer={opensDrawer}
      aria-label={link.label}
      className="after:absolute after:inset-0"
    >
      {children}
    </Link>
  );
}

function LinkedCell({ link, children }: { link: RowLink | undefined; children: ReactNode }) {
  return link === undefined ? children : <RowAnchor link={link}>{children}</RowAnchor>;
}

export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  empty,
  rowLink,
  total,
  minWidth,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return <p className="text-ink-muted p-6 text-[15px] font-semibold">{empty}</p>;
  }

  const totalIndex =
    total === undefined ? -1 : columns.findIndex((column) => column.key === total.column);

  const fixed = columns.some((column) => column.width !== undefined);

  return (
    <div className="isolate max-h-[70dvh] overflow-auto">
      <table className={cn("w-full border-collapse", fixed && "table-fixed")} style={{ minWidth }}>
        {fixed ? (
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} style={{ width: column.width }} />
            ))}
          </colgroup>
        ) : null}
        <thead className="bg-surface-page">
          <tr className="border-line border-b-[1.5px]">
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(headAlign[column.align ?? "start"], fixed && "whitespace-normal")}
              >
                {column.hideHeader === true ? (
                  <span className="sr-only">{column.header}</span>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const link = rowLink?.(row);

            return (
              <tr
                key={rowKey(row)}
                className={cn(tableRowClasses, link === undefined ? undefined : "relative")}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      fixed ? wrappedCellClasses : tableCellClasses,
                      cellAlign[column.align ?? "start"],
                      column.interactive === true && link !== undefined && "relative z-10",
                      column.className,
                    )}
                  >
                    {column.rowLink === true ? (
                      <LinkedCell link={link}>{column.cell(row, index)}</LinkedCell>
                    ) : (
                      column.cell(row, index)
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {total === undefined || totalIndex < 0 ? null : (
          <TableTotalRow
            label={total.label}
            value={total.value}
            columnsBefore={totalIndex}
            columnsAfter={columns.length - totalIndex - 1}
          />
        )}
      </table>
    </div>
  );
}
