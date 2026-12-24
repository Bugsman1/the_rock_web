import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { isLocale } from "@/i18n/locales";
import type { Locale } from "@/i18n/locales";
import { ActionButton } from "./ActionLink";
import { Button } from "./Button";
import { buttonClasses } from "./buttonClasses";
import { useModalDialog } from "./Drawer";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";

export type PdfFile = {
  file: Blob;
  fileName: string;
};

type PdfPreview = {
  url: string;
  fileName: string;
};

export function usePdfPreview(load: (language: Locale) => Promise<PdfFile | undefined>) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<PdfPreview>();

  async function open(language: Locale) {
    setLoading(true);
    setFailed(false);

    const pdf = await load(language);

    setLoading(false);

    if (pdf === undefined) {
      setFailed(true);
      return;
    }

    setPreview({ url: URL.createObjectURL(pdf.file), fileName: pdf.fileName });
  }

  function close() {
    if (preview !== undefined) {
      URL.revokeObjectURL(preview.url);
    }

    setPreview(undefined);
  }

  return { loading, failed, preview, open, close };
}

export function PdfPreviewDialog({
  preview,
  title,
  onClose,
}: {
  preview: PdfPreview | undefined;
  title?: string;
  onClose: () => void;
}) {
  const t = useTranslations("common.pdf");
  const common = useTranslations("common");
  const dialogRef = useModalDialog(preview !== undefined);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const titleId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (preview !== undefined) {
          onClose();
        }
      }}
      className="bg-surface text-ink shadow-card rounded-card m-auto h-[90dvh] w-[calc(100%-2rem)] max-w-5xl overflow-hidden p-0 backdrop:bg-neutral-900/40"
    >
      {preview === undefined ? null : (
        <div className="flex h-full flex-col">
          <header className="border-line flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] px-5 py-3">
            <h2 id={titleId} className="text-ink text-[18px] font-bold">
              {title ?? t("previewTitle")}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                width="auto"
                onClick={() => frameRef.current?.contentWindow?.print()}
              >
                <Icon name="printer" />
                {t("print")}
              </Button>
              <a
                href={preview.url}
                download={preview.fileName}
                className={buttonClasses("secondary", "auto")}
              >
                <Icon name="download" />
                {t("download")}
              </a>
              <IconButton
                icon="cancel"
                label={common("close")}
                iconClassName="h-7 w-7"
                onClick={onClose}
              />
            </div>
          </header>
          <iframe
            ref={frameRef}
            title={title ?? t("previewTitle")}
            src={preview.url}
            className="w-full flex-1 border-0"
          />
        </div>
      )}
    </dialog>
  );
}

type PdfButtonProps = {
  load: (language: Locale) => Promise<PdfFile | undefined>;
  label: string;
  ariaLabel: string;
  failedMessage: string;
};

export function PdfButton({ load, label, ariaLabel, failedMessage }: PdfButtonProps) {
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview(load);

  return (
    <>
      <ActionButton
        icon="file-type-pdf"
        variant="ghost"
        busy={loading}
        ariaLabel={ariaLabel}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {label}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-danger-700 self-center text-[12px] font-semibold">
          {failedMessage}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </>
  );
}
