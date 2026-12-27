import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import { isLocale } from "@/i18n/locales";
import { getDeliveriesInvoice } from "./suppliersApi";

type DeliveriesInvoiceProps = {
  ids: readonly string[];
  label: string;
  disabled?: boolean;
};

/** One invoice for several deliveries of one supplier in one project. */
export function DeliveriesInvoice({ ids, label, disabled = false }: DeliveriesInvoiceProps) {
  const t = useTranslations("suppliers.account");
  const common = useTranslations("common");
  const locale = useLocale();
  const [reason, setReason] = useState<string>();
  const { loading, failed, preview, open, close } = usePdfPreview(async (language) => {
    setReason(undefined);
    const result = await getDeliveriesInvoice(ids, language, t("invoicesFileName", { language }));

    if (result.ok) return result.pdf;

    setReason(result.reason);
    return undefined;
  });

  return (
    <div className="flex flex-wrap items-center gap-3">
      {loading ? (
        <div className="w-40">
          <LoadingDots label={common("loading")} />
        </div>
      ) : (
        <Button
          variant="secondary"
          width="auto"
          disabled={disabled}
          onClick={() => {
            if (isLocale(locale)) void open(locale);
          }}
        >
          <Icon name="file-type-pdf" />
          {label}
        </Button>
      )}
      {failed ? (
        <span role="alert" className="text-danger-700 text-[13px] font-semibold">
          {reason ?? t("invoiceFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </div>
  );
}
