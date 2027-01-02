import { useLocale, useTranslations } from "use-intl";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { IconButton } from "@/components/ui/IconButton";
import { TablePanel } from "@/components/ui/TablePanel";
import { formatCount, formatDateTime, formatMoney } from "@/lib/format";
import type { ParkTransfer } from "./parkTransfers";

type ParkTransfersPanelProps = {
  transfers: readonly ParkTransfer[];
  /** Absent for a role that cannot delete; only the last transfer can be. */
  onDelete: ((transfer: ParkTransfer) => void) | undefined;
};

export function ParkTransfersPanel({ transfers, onDelete }: ParkTransfersPanelProps) {
  const t = useTranslations("shipments.parkTransfers");
  const parkNames = useTranslations("parks");
  const locale = useLocale();
  const last = transfers.at(-1);
  const text = (value: string) => (value === "" ? "—" : <span dir="auto">{value}</span>);
  const columns: DataColumn<ParkTransfer>[] = [
    {
      key: "date",
      header: t("columns.date"),
      className: "text-ink-muted font-semibold",
      cell: (row) => formatDateTime(row.at, locale),
    },
    {
      key: "from",
      header: t("columns.from"),
      className: "text-ink font-semibold",
      cell: (row) => parkNames(row.from),
    },
    {
      key: "to",
      header: t("columns.to"),
      className: "text-ink font-bold",
      cell: (row) => parkNames(row.to),
    },
    {
      key: "bags",
      header: t("bags"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (row) => formatCount(row.bagCount, locale),
    },
    {
      key: "cost",
      header: t("cost"),
      align: "end",
      className: "text-ink font-bold",
      cell: (row) => formatMoney(row.cost, locale),
    },
    {
      key: "notes",
      header: t("notes"),
      className: "text-ink-muted font-semibold",
      cell: (row) => text(row.notes),
    },
    {
      key: "by",
      header: t("columns.by"),
      className: "text-ink font-semibold",
      cell: (row) => text(row.byName),
    },
  ];

  if (onDelete !== undefined) {
    columns.push({
      key: "actions",
      header: t("columns.actions"),
      hideHeader: true,
      align: "end",
      interactive: true,
      cell: (row) =>
        row.id === last?.id ? (
          <IconButton icon="trash" label={t("delete")} onClick={() => onDelete(row)} />
        ) : null,
    });
  }

  return (
    <TablePanel title={t("historyTitle")}>
      <DataTable
        columns={columns}
        rows={transfers}
        rowKey={(row) => row.id}
        empty={t("historyTitle")}
      />
    </TablePanel>
  );
}
