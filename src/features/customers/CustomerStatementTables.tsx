import type { ReactNode } from "react";
import { useLocale, useTranslations } from "use-intl";
import { BalanceAmount } from "@/components/account/AccountStatement";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { StatusBadge, TablePanel } from "@/components/ui/TablePanel";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { StatementLine, StatementSettlement } from "./customerStatement";

export function StatementLinesTable({
  lines,
  filter,
}: {
  lines: readonly StatementLine[];
  filter: ReactNode;
}) {
  const t = useTranslations("customers.statement.lines");
  const history = useTranslations("customers.debts.history");
  const locale = useLocale();
  const amountOf = (line: StatementLine, type: StatementLine["type"]) =>
    line.type === type ? formatMoney(line.amount, locale) : "—";
  const columns: DataColumn<StatementLine>[] = [
    {
      key: "date",
      header: t("date"),
      className: "text-ink-muted font-semibold",
      cell: (line) => formatDateTime(line.at, locale),
    },
    {
      key: "type",
      header: t("type"),
      cell: (line) => <StatusBadge label={history(line.type)} />,
    },
    {
      key: "description",
      header: t("description"),
      className: "text-ink-muted max-w-60 font-semibold",
      cell: (line) =>
        line.description === "" ? (
          "—"
        ) : (
          <span dir="auto" title={line.description} className="block truncate">
            {line.description}
          </span>
        ),
    },
    {
      key: "debt",
      header: t("debt"),
      align: "end",
      className: "text-danger-700 font-semibold",
      cell: (line) => amountOf(line, "debt"),
    },
    {
      key: "payment",
      header: t("payment"),
      align: "end",
      className: "text-success-700 font-semibold",
      cell: (line) => amountOf(line, "payment"),
    },
    {
      key: "balance",
      header: t("balance"),
      align: "end",
      className: "text-ink font-bold",
      cell: (line) => <BalanceAmount amount={line.balance} />,
    },
    {
      key: "by",
      header: t("by"),
      className: "text-ink font-semibold",
      cell: (line) => <span dir="auto">{line.byName === "" ? "—" : line.byName}</span>,
    },
  ];

  return (
    <TablePanel title={t("title")} filter={filter}>
      <DataTable columns={columns} rows={lines} rowKey={(line) => line.key} empty={t("empty")} />
    </TablePanel>
  );
}

export function StatementSettlementsTable({
  settlements,
  totalDue,
}: {
  settlements: readonly StatementSettlement[];
  totalDue: number;
}) {
  const t = useTranslations("customers.statement.settlements");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const charge = (
    key: "transport" | "unloading" | "grinding" | "refining" | "debts" | "totalDue",
    read: (row: StatementSettlement) => number,
  ): DataColumn<StatementSettlement> => ({
    key,
    header: t(key),
    align: "end",
    className: "text-ink font-semibold",
    cell: (row: StatementSettlement) => money(read(row)),
  });
  const columns: DataColumn<StatementSettlement>[] = [
    {
      key: "date",
      header: t("date"),
      className: "text-ink-muted font-semibold",
      cell: (row) => formatDateTime(row.at, locale),
    },
    {
      key: "number",
      header: t("number"),
      className: "text-ink font-semibold",
      cell: (row) => <span dir="ltr">{row.number}</span>,
    },
    {
      key: "shipment",
      header: t("shipment"),
      className: "text-ink font-bold",
      cell: (row) =>
        row.shipmentNumber === undefined ? "—" : <span dir="ltr">{row.shipmentNumber}</span>,
    },
    charge("transport", (row) => row.transport),
    charge("unloading", (row) => row.unloading),
    charge("grinding", (row) => row.grinding),
    charge("refining", (row) => row.refining),
    charge("debts", (row) => row.debts),
    { ...charge("totalDue", (row) => row.totalDue), className: "text-ink font-bold" },
    {
      key: "return",
      header: t("return"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (row) => (row.returnAmount === undefined ? "—" : money(row.returnAmount)),
    },
    {
      key: "result",
      header: t("result"),
      align: "end",
      className: "font-bold",
      cell: (row) =>
        row.result === undefined ? (
          "—"
        ) : (
          <span className={cn(row.result < 0 ? "text-danger-700" : "text-success-700")}>
            {money(row.result)}
          </span>
        ),
    },
  ];

  return (
    <TablePanel title={t("title")}>
      <DataTable
        columns={columns}
        rows={settlements}
        rowKey={(row) => row.id}
        empty={t("empty")}
        total={{ label: t("total"), column: "totalDue", value: money(totalDue) }}
      />
    </TablePanel>
  );
}
