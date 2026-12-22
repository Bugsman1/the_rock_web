import { useLocale, useTranslations } from "use-intl";
import { DataTable } from "@/components/ui/DataTable";
import { IconButton } from "@/components/ui/IconButton";
import { TablePanel } from "@/components/ui/TablePanel";
import { formatCount, formatDateTime, formatMoney } from "@/lib/format";
import { InvoiceDownload } from "./InvoiceDownload";
import type { ShipmentArrival } from "./shipmentArrivals";
import { arrivalRowsOf } from "./shipmentDetail";
import type { ArrivalRow, ShipmentDetail } from "./shipmentDetail";

type ArrivalsPanelProps = {
  shipment: ShipmentDetail;
  editable: boolean;
  onEdit: (arrival: ShipmentArrival) => void;
  onDelete: (arrival: ShipmentArrival) => void;
};

export function ArrivalsPanel({ shipment, editable, onEdit, onDelete }: ArrivalsPanelProps) {
  const t = useTranslations("shipments.arrivals");
  const transports = useTranslations("shipments.transportMethods");
  const form = useTranslations("shipments.form");
  const invoice = useTranslations("shipments.invoice");
  const locale = useLocale();

  function money(amount: number) {
    return formatMoney(amount, locale);
  }

  return (
    <TablePanel title={t("title")}>
      <DataTable
        columns={[
          {
            key: "number",
            header: t("columns.number"),
            className: "text-ink font-bold",
            cell: (row: ArrivalRow) => formatCount(row.number, locale),
          },
          {
            key: "arrivedAt",
            header: t("columns.arrivedAt"),
            className: "text-ink-muted font-semibold",
            cell: (row: ArrivalRow) => formatDateTime(row.arrivedAt, locale),
          },
          {
            key: "bags",
            header: t("columns.bags"),
            align: "end",
            className: "text-ink font-bold",
            cell: (row: ArrivalRow) => formatCount(row.bagCount, locale),
          },
          {
            key: "takenBack",
            header: t("columns.takenBack"),
            align: "end",
            className: "text-ink-muted font-semibold",
            cell: (row: ArrivalRow) =>
              row.takenBackBags > 0 ? formatCount(row.takenBackBags, locale) : "—",
          },
          {
            key: "transportMethod",
            header: t("columns.transportMethod"),
            className: "text-ink font-semibold",
            cell: (row: ArrivalRow) => transports(row.transportMethod),
          },
          {
            key: "driver",
            header: t("columns.driver"),
            className: "text-ink-muted font-semibold",
            cell: (row: ArrivalRow) => (
              <div className="flex flex-col">
                <span>{row.driverName ?? form("outsideDriver")}</span>
                {row.transportAgency === "" ? null : (
                  <span dir="auto" className="text-ink">
                    {row.transportAgency}
                  </span>
                )}
                {row.driverPhone === "" ? null : <bdi dir="ltr">{row.driverPhone}</bdi>}
              </div>
            ),
          },
          {
            key: "bagFare",
            header: t("columns.bagFare"),
            align: "end",
            className: "text-ink font-semibold",
            cell: (row: ArrivalRow) => money(row.bagFare),
          },
          {
            key: "transport",
            header: t("columns.transport"),
            align: "end",
            className: "text-ink font-bold",
            cell: (row: ArrivalRow) => money(row.transportTotal),
          },
          {
            key: "invoice",
            header: invoice("column"),
            align: "center",
            interactive: true,
            cell: (row: ArrivalRow) => (
              <InvoiceDownload
                shipment={shipment}
                parts={row.invoiceParts}
                arrival={{ id: row.id, number: row.number }}
              />
            ),
          },
          ...(editable
            ? [
                {
                  key: "actions",
                  header: t("columns.actions"),
                  hideHeader: true,
                  interactive: true,
                  cell: (row: ArrivalRow) => {
                    const { arrival } = row;

                    return arrival === undefined ? null : (
                      <div className="flex items-center justify-end gap-1">
                        <IconButton
                          icon="pencil"
                          label={t("edit", { number: row.number })}
                          onClick={() => onEdit(arrival)}
                        />
                        <IconButton
                          icon="trash"
                          label={t("delete", { number: row.number })}
                          onClick={() => onDelete(arrival)}
                        />
                      </div>
                    );
                  },
                },
              ]
            : []),
        ]}
        rows={arrivalRowsOf(shipment)}
        rowKey={(row) => row.id}
        empty={t("title")}
      />
    </TablePanel>
  );
}
