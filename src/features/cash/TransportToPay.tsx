import { useLocale, useTranslations } from "use-intl";
import { ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { PanelError, TablePanel } from "@/components/ui/TablePanel";
import { errorKind } from "@/lib/api/client";
import type { Loaded } from "@/lib/api/client";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { ShipmentRecord } from "@/lib/shipments";

type TransportToPayProps = {
  shipments: Loaded<readonly ShipmentRecord[]>;
  payHref: ((shipment: ShipmentRecord) => string) | undefined;
};

export function TransportToPay({ shipments, payHref }: TransportToPayProps) {
  const t = useTranslations("cash.transport");
  const errors = useTranslations("errors");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const columns: DataColumn<ShipmentRecord>[] = [
    {
      key: "number",
      header: t("columns.shipment"),
      className: "text-ink font-bold",
      cell: (shipment) => shipment.shipmentNumber,
    },
    {
      key: "client",
      header: t("columns.client"),
      className: "text-ink font-semibold",
      cell: (shipment) => <span dir="auto">{shipment.customerName}</span>,
    },
    {
      key: "arrivedAt",
      header: t("columns.arrivedAt"),
      className: "text-ink-muted font-semibold",
      cell: (shipment) => formatDateTime(shipment.arrivedAt, locale),
    },
    {
      key: "total",
      header: t("columns.total"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (shipment) => money(shipment.transportTotal),
    },
    {
      key: "paid",
      header: t("columns.paid"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (shipment) => money(shipment.paid),
    },
    {
      key: "left",
      header: t("columns.left"),
      align: "end",
      className: "text-ink font-bold",
      cell: (shipment) => money(shipment.amountLeft),
    },
    ...(payHref === undefined
      ? []
      : [
          {
            key: "pay",
            header: t("columns.action"),
            align: "end" as const,
            cell: (shipment: ShipmentRecord) => (
              <ActionLink
                href={payHref(shipment)}
                icon="receipt"
                variant="ghost"
                ariaLabel={t("payLabel", { number: shipment.shipmentNumber })}
              >
                {t("pay")}
              </ActionLink>
            ),
          },
        ]),
  ];

  return (
    <TablePanel title={t("title")}>
      {shipments.ok ? (
        <DataTable
          columns={columns}
          rows={shipments.data}
          rowKey={(shipment) => shipment.id}
          empty={t("empty")}
        />
      ) : (
        <PanelError
          message={errors(`${errorKind(shipments.status)}.description`)}
          code={errors("status", { status: String(shipments.status) })}
        />
      )}
    </TablePanel>
  );
}
