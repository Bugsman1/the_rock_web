import { useState } from "react";
import { useTranslations } from "use-intl";
import { Icon } from "@/components/ui/Icon";
import { PdfPreviewDialog } from "@/components/ui/PdfPreview";
import { locales } from "@/i18n/locales";
import type { ShipmentRecord } from "@/lib/shipments";
import { useInvoicePreview } from "./InvoicePreview";
import type { InvoicePart } from "./shipmentsApi";

const invoiceButtonClasses =
  "rounded-action text-brand-700 hover:bg-surface-hover inline-flex h-9 cursor-pointer items-center justify-center text-[14px] font-bold";

type InvoiceDownloadProps = {
  shipment: ShipmentRecord;
  parts?: readonly InvoicePart[];
  arrival?: { id: string; number: number };
};

export function InvoiceDownload({ shipment, parts = ["all"], arrival }: InvoiceDownloadProps) {
  const t = useTranslations("shipments.invoice");
  const saved = useTranslations("shipments.form.saved");
  const common = useTranslations("common");
  const [choosing, setChoosing] = useState(false);
  const [part, setPart] = useState<InvoicePart>();
  const { loading, failed, preview, open, close } = useInvoicePreview(
    shipment.id,
    part,
    arrival?.id,
  );
  const openLabel =
    arrival === undefined
      ? t("open", { number: shipment.shipmentNumber })
      : t("openArrival", { number: shipment.shipmentNumber, arrival: arrival.number });
  const choosingPart = choosing && parts.length > 1 && part === undefined;

  function stopChoosing() {
    setChoosing(false);
    setPart(undefined);
  }

  if (loading) {
    return <span className="text-ink-muted text-[13px] font-semibold">{saved("downloading")}</span>;
  }

  return (
    <div className="flex flex-col gap-1">
      {choosingPart ? (
        <div
          role="group"
          aria-label={t("choosePart", { number: shipment.shipmentNumber })}
          className="flex flex-wrap items-center gap-1"
        >
          {parts.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => setPart(choice)}
              className={`${invoiceButtonClasses} border-line border-[1.5px] px-2.5`}
            >
              {t(`parts.${choice}`)}
            </button>
          ))}
          <button
            type="button"
            onClick={stopChoosing}
            aria-label={common("close")}
            className={`${invoiceButtonClasses} text-ink-muted size-9`}
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      ) : choosing ? (
        <div
          role="group"
          aria-label={t("languages", { number: shipment.shipmentNumber })}
          className="flex items-center gap-1"
        >
          {locales.map((language) => (
            <button
              key={language}
              type="button"
              onClick={() => {
                stopChoosing();
                void open(language);
              }}
              className={`${invoiceButtonClasses} border-line border-[1.5px] px-2.5`}
            >
              {t(language)}
            </button>
          ))}
          <button
            type="button"
            onClick={stopChoosing}
            aria-label={common("close")}
            className={`${invoiceButtonClasses} text-ink-muted size-9`}
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setChoosing(true)}
          aria-label={openLabel}
          title={openLabel}
          className={`${invoiceButtonClasses} text-danger-700 size-11`}
        >
          <Icon name="file-type-pdf" className="h-8 w-8" />
        </button>
      )}
      {failed ? (
        <p role="alert" className="text-danger-700 text-[12px] font-semibold">
          {saved("failed")}
        </p>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </div>
  );
}
