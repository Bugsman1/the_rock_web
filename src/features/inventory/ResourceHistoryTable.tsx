import { useLocale, useTranslations } from "use-intl";
import { CashStatusBadge } from "@/components/cash/CashStatusBadge";
import { StatusBadge } from "@/components/ui/TablePanel";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { formatCount, formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { refiningCorrectionType } from "./resources";
import type { ResourceChange } from "./resources";

export function ChangeTypeCell({ change }: { change: ResourceChange }) {
  const t = useTranslations("inventory");
  const locale = useLocale();
  const correction = refiningCorrectionType(change);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge
        label={
          correction === undefined
            ? t(`changeTypes.${change.type}`)
            : t(`refiningChangeTypes.${correction}`)
        }
      />
      {change.supplierName === "" ? null : (
        <span dir="auto" className="text-ink-muted text-sm font-semibold">
          {change.supplierName}
        </span>
      )}
      {change.shipmentNumber === undefined ? null : (
        <span className="text-ink-muted text-[13px] font-semibold">
          <span dir="ltr">{change.shipmentNumber}</span>
          {change.grindingSequence === undefined
            ? null
            : ` · ${t("grindingNumber", { number: formatCount(change.grindingSequence, locale) })}`}
        </span>
      )}
    </div>
  );
}

type HistoryTableProps = {
  changes: readonly ResourceChange[];
  showsLoss: boolean;
};

export function HistoryTable({ changes, showsLoss }: HistoryTableProps) {
  const t = useTranslations("inventory");
  const locale = useLocale();
  const quantity = (value: number) => formatQuantity(value, locale);
  const columns: DataColumn<ResourceChange>[] = [
    {
      key: "at",
      header: t("fields.changedAt"),
      className: "text-ink-muted font-semibold",
      cell: (change) => formatDateTime(change.at, locale),
    },
    {
      key: "type",
      header: t("fields.changeType"),
      cell: (change) => <ChangeTypeCell change={change} />,
    },
    {
      key: "quantity",
      header: t("fields.quantity"),
      align: "end",
      className: "text-ink font-bold",
      cell: (change) => quantity(change.quantity),
    },
    {
      key: "before",
      header: t("fields.quantityBefore"),
      align: "end",
      className: "text-ink-muted font-semibold",
      cell: (change) => quantity(change.quantityBefore),
    },
    {
      key: "after",
      header: t("fields.quantityAfter"),
      align: "end",
      className: "text-brand-700 font-bold",
      cell: (change) => quantity(change.quantityAfter),
    },
    ...(showsLoss
      ? [
          {
            key: "loss",
            header: t("fields.loss"),
            align: "end" as const,
            className: "font-bold",
            cell: ({ loss }: ResourceChange) =>
              loss === undefined ? (
                "—"
              ) : loss < 0 ? (
                <span className="text-success-700">
                  {t("surplus", { quantity: quantity(-loss) })}
                </span>
              ) : (
                <span className="text-danger-700">{quantity(loss)}</span>
              ),
          },
        ]
      : []),
    {
      key: "price",
      header: t("fields.price"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (change) => (change.price === undefined ? "—" : formatMoney(change.price, locale)),
    },
    {
      key: "cash",
      header: t("fields.cash"),
      cell: (change) =>
        change.cashStatus === undefined ? "—" : <CashStatusBadge status={change.cashStatus} />,
    },
    {
      key: "note",
      header: t("fields.note"),
      className: "text-ink-muted max-w-60 font-semibold",
      cell: (change) =>
        change.note === "" ? (
          "—"
        ) : (
          <span dir="auto" title={change.note} className="block truncate">
            {change.note}
          </span>
        ),
    },
    {
      key: "by",
      header: t("fields.changedBy"),
      className: "text-ink font-semibold",
      cell: (change) => <span dir="auto">{change.byName === "" ? "—" : change.byName}</span>,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={changes}
      rowKey={(change) => change.id}
      empty={t("historyEmpty")}
    />
  );
}
