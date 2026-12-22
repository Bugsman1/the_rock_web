import { useLocale, useTranslations } from "use-intl";
import { DataTable } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/TablePanel";
import { formatCount, formatDateTime, formatQuantity } from "@/lib/format";
import type { BoxMovement } from "./refiningBox";

export function BoxHistoryTable({ movements }: { movements: readonly BoxMovement[] }) {
  const t = useTranslations("refiningBox");
  const locale = useLocale();
  const quantity = (value: number) => formatQuantity(value, locale);

  return (
    <DataTable
      columns={[
        {
          key: "at",
          header: t("fields.at"),
          className: "text-ink-muted font-semibold",
          cell: (movement: BoxMovement) => formatDateTime(movement.at, locale),
        },
        {
          key: "type",
          header: t("fields.type"),
          cell: (movement: BoxMovement) => (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label={t(`types.${movement.type}`)} />
              {movement.shipmentNumber === undefined ? null : (
                <span className="text-ink-muted text-[13px] font-semibold">
                  <span dir="ltr">{movement.shipmentNumber}</span>
                  {movement.grindingSequence === undefined
                    ? null
                    : ` · ${t("grindingNumber", { number: formatCount(movement.grindingSequence, locale) })}`}
                </span>
              )}
            </div>
          ),
        },
        {
          key: "quantity",
          header: t("fields.quantity"),
          align: "end",
          className: "text-ink font-bold",
          cell: (movement: BoxMovement) => quantity(movement.quantity),
        },
        {
          key: "before",
          header: t("fields.before"),
          align: "end",
          className: "text-ink-muted font-semibold",
          cell: (movement: BoxMovement) => quantity(movement.quantityBefore),
        },
        {
          key: "after",
          header: t("fields.after"),
          align: "end",
          className: "text-brand-700 font-bold",
          cell: (movement: BoxMovement) => quantity(movement.quantityAfter),
        },
        {
          key: "note",
          header: t("fields.note"),
          className: "text-ink-muted max-w-60 font-semibold",
          cell: (movement: BoxMovement) =>
            movement.note === "" ? (
              "—"
            ) : (
              <span dir="auto" title={movement.note} className="block truncate">
                {movement.note}
              </span>
            ),
        },
        {
          key: "by",
          header: t("fields.by"),
          className: "text-ink font-semibold",
          cell: (movement: BoxMovement) => (
            <span dir="auto">{movement.byName === "" ? "—" : movement.byName}</span>
          ),
        },
      ]}
      rows={movements}
      rowKey={(movement) => movement.id}
      empty={t("history.empty")}
    />
  );
}
