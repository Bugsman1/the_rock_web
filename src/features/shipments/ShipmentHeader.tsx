import type { ReactNode } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ShipmentStatusBadge } from "@/components/shipments/ShipmentBadges";
import { DetailList } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { cn } from "@/lib/cn";
import { formatCount, formatDateTime, formatMoney } from "@/lib/format";
import { bagsToGrind } from "@/lib/shipments";
import { InvoiceDownload } from "./InvoiceDownload";
import { invoicePartsOf } from "./shipmentDetail";
import type { ShipmentDetail } from "./shipmentDetail";

export function ShipmentDetails({
  shipment,
  projectName,
}: {
  shipment: ShipmentDetail;
  projectName: string;
}) {
  const t = useTranslations("shipments.form");
  const transports = useTranslations("shipments.transportMethods");
  const locale = useLocale();

  return (
    <section className="rounded-card border-line bg-surface border-[1.5px] p-6">
      <DetailList
        items={[
          { label: t("customerName"), value: shipment.customerName },
          { label: t("phone"), value: shipment.phone },
          { label: t("arrivalDate"), value: formatDateTime(shipment.arrivedAt, locale) },
          { label: t("bagCount"), value: formatCount(shipment.firstBagCount, locale) },
          { label: t("transportMethod"), value: transports(shipment.transportMethod) },
          { label: t("driver"), value: shipment.vehicle?.name ?? t("outsideDriver") },
          ...(shipment.passengersTransportMethod === undefined
            ? []
            : [
                {
                  label: t("passengersTransportMethod"),
                  value: transports(shipment.passengersTransportMethod),
                },
                {
                  label: t("passengersDriver"),
                  value: shipment.passengersVehicle?.name ?? t("outsideDriver"),
                },
              ]),
          ...(shipment.vehicle === undefined
            ? []
            : [
                { label: t("taxPerBag"), value: formatMoney(shipment.taxPerBag, locale) },
                { label: t("taxesTotal"), value: formatMoney(shipment.taxesTotal, locale) },
              ]),
          { label: t("source"), value: shipment.source },
          ...(shipment.transportAgency === ""
            ? []
            : [{ label: t("transportAgency"), value: shipment.transportAgency }]),
          ...(shipment.driverPhone === ""
            ? []
            : [{ label: t("driverPhone"), value: shipment.driverPhone }]),
          ...(shipment.unloadingFare === undefined
            ? []
            : [{ label: t("unloadingFare"), value: formatMoney(shipment.unloadingFare, locale) }]),
          ...(shipment.unloadingFare === undefined && shipment.unloadingTotal === 0
            ? []
            : [
                { label: t("unloadingTotal"), value: formatMoney(shipment.unloadingTotal, locale) },
              ]),
          { label: t("mill"), value: projectName },
          { label: t("notes"), value: shipment.notes === "" ? "—" : shipment.notes },
        ]}
      />
    </section>
  );
}

function HeaderFact({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <dt className="text-ink-muted text-[13px] font-semibold">{label}</dt>
      <dd className="text-ink text-start text-[15px] font-bold break-words">{children}</dd>
    </div>
  );
}

export function ShipmentHeader({
  shipment,
  projectName,
  showPark = false,
}: {
  shipment: ShipmentDetail;
  projectName: string;
  showPark?: boolean;
}) {
  const t = useTranslations("shipments.detail");
  const parkNames = useTranslations("parks");
  const locale = useLocale();

  return (
    <section className="rounded-card border-line bg-surface flex flex-col border-[1.5px]">
      <div className="border-line flex flex-wrap items-center justify-between gap-4 border-b p-5">
        <div className="flex flex-wrap items-center gap-3">
          <PageTitle>{t("title", { number: shipment.shipmentNumber })}</PageTitle>
          {shipment.cancellation === undefined ? null : <ShipmentStatusBadge status="cancelled" />}
        </div>
        <InvoiceDownload shipment={shipment} parts={invoicePartsOf(shipment)} />
      </div>

      <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <HeaderFact label={t("client")}>
          <span className="block text-start">
            <bdi>{shipment.customerName}</bdi>
          </span>
          <span className="text-ink-muted block text-start text-[13px] font-semibold">
            <bdi dir="ltr">{shipment.phone}</bdi>
          </span>
        </HeaderFact>
        <HeaderFact label={t("project")}>{projectName}</HeaderFact>
        {showPark ? (
          <HeaderFact label={t("currentPark")}>
            {shipment.currentPark === undefined ? "—" : parkNames(shipment.currentPark)}
          </HeaderFact>
        ) : null}
        <HeaderFact label={t("arrivedAt")}>{formatDateTime(shipment.arrivedAt, locale)}</HeaderFact>
        <HeaderFact label={t("currentBags")}>
          {formatCount(bagsToGrind(shipment), locale)}
        </HeaderFact>
        <HeaderFact label={t("testBags")}>{formatCount(shipment.testBags, locale)}</HeaderFact>
        {shipment.takenBackBags > 0 ? (
          <HeaderFact label={t("takenBackBags")}>
            {formatCount(shipment.takenBackBags, locale)}
          </HeaderFact>
        ) : null}
        <HeaderFact label={t("totalBags")}>{formatCount(shipment.bagCount, locale)}</HeaderFact>
        {shipment.cancellation === undefined ? null : (
          <>
            <HeaderFact label={t("cancelledAt")}>
              <span className="block text-start">
                {formatDateTime(shipment.cancellation.cancelledAt, locale)}
              </span>
              <span className="text-ink-muted block text-start text-[13px] font-semibold">
                <bdi>{shipment.cancellation.byName}</bdi>
              </span>
            </HeaderFact>
            {shipment.cancellation.reason === "" ? null : (
              <HeaderFact label={t("cancelReason")} className="sm:col-span-2 lg:col-span-4">
                <span dir="auto" className="block text-start">
                  {shipment.cancellation.reason}
                </span>
              </HeaderFact>
            )}
          </>
        )}
      </dl>
    </section>
  );
}
