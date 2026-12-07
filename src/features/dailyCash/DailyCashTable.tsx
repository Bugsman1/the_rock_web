import { useLocale, useTranslations } from "use-intl";
import { CashStatusBadge } from "@/components/cash/CashStatusBadge";
import { SignedAmount } from "@/components/cash/SignedAmount";
import { ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { useCan } from "@/lib/accessContext";
import { formatDateTime } from "@/lib/format";
import { isSpendEditable } from "./dailyCash";
import type { DailyMovement } from "./dailyCash";
import type { DailyCashDrawer } from "./dailyCashQuery";

type DailyCashTableProps = {
  movements: readonly DailyMovement[];
  filtered: boolean;
  hrefOf: (drawer: DailyCashDrawer) => string;
};

export function DailyCashTable({ movements, filtered, hrefOf }: DailyCashTableProps) {
  const t = useTranslations("dailyCash");
  const locale = useLocale();
  const can = useCan();
  const canEdit = can("daily_cash", "edit");
  const canDelete = can("daily_cash", "delete");
  const columns: DataColumn<DailyMovement>[] = [
    {
      key: "date",
      header: t("fields.date"),
      className: "text-ink-muted font-semibold",
      cell: (row) => formatDateTime(row.at, locale),
    },
    {
      key: "type",
      header: t("fields.type"),
      className: "text-ink font-semibold",
      cell: (row) => t(`types.${row.type}`),
    },
    {
      key: "description",
      header: t("fields.description"),
      className: "text-ink font-semibold",
      cell: (row) => (row.description === "" ? "—" : <span dir="auto">{row.description}</span>),
    },
    {
      key: "amount",
      header: t("fields.amount"),
      align: "end",
      className: "font-bold",
      cell: (row) => <SignedAmount transaction={row} />,
    },
    {
      key: "by",
      header: t("fields.by"),
      className: "text-ink font-semibold",
      cell: (row) => (row.byName === "" ? "—" : <span dir="auto">{row.byName}</span>),
    },
    {
      key: "status",
      header: t("fields.status"),
      cell: (row) => <CashStatusBadge status={row.status} />,
    },
  ];

  if (canEdit || canDelete) {
    columns.push({
      key: "actions",
      header: t("fields.actions"),
      align: "center",
      interactive: true,
      cell: (row) =>
        isSpendEditable(row) ? (
          <div className="flex flex-wrap justify-center gap-2">
            {canEdit ? (
              <ActionLink
                href={hrefOf({ kind: "edit", id: row.id })}
                icon="pencil"
                ariaLabel={t("editLabel", { date: formatDateTime(row.at, locale) })}
              >
                {t("edit")}
              </ActionLink>
            ) : null}
            {canDelete ? (
              <ActionLink
                href={hrefOf({ kind: "delete", id: row.id })}
                icon="trash"
                tone="danger"
                ariaLabel={t("deleteLabel", { date: formatDateTime(row.at, locale) })}
              >
                {t("delete")}
              </ActionLink>
            ) : null}
          </div>
        ) : null,
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={movements}
      rowKey={(row) => row.id}
      empty={filtered ? t("list.noResults") : t("list.empty")}
    />
  );
}
