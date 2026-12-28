import { useState } from "react";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ActionButton } from "@/components/ui/ActionLink";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import { isLocale } from "@/i18n/locales";
import { useResourceName } from "@/components/resources/useResourceName";
import { ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import type { DataColumn } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { StatusBadge, TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { cn } from "@/lib/cn";
import { supplierHref } from "@/lib/routes";
import type { SupplierDrawer } from "@/lib/routes";
import { DeliveriesInvoice } from "./DeliveriesInvoice";
import { accountRows, INVOICE_MAX_DELIVERIES, oldestFirst } from "./supplierAccount";
import type { AccountEntry, AccountRow } from "./supplierAccount";
import { BalanceAmount } from "./SupplierParts";
import { getBatchDeliveryIds, getDeliveriesInvoice, getDeliveryInvoice } from "./suppliersApi";

function editDrawerOf(entry: AccountEntry): SupplierDrawer {
  return entry.type === "payment" ? { payment: entry.id } : { delivery: entry.id };
}

function deleteDrawerOf(entry: AccountEntry): SupplierDrawer {
  return entry.type === "payment" ? { deletePayment: entry.id } : { deleteDelivery: entry.id };
}

function DeliveryInvoice({ entry }: { entry: AccountEntry }) {
  const t = useTranslations("suppliers.account");
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview((language) =>
    getDeliveryInvoice(entry.id, language, t("invoiceFileName", { id: entry.id, language })),
  );

  return (
    <>
      <ActionButton
        icon="file-type-pdf"
        variant="ghost"
        busy={loading}
        ariaLabel={t("invoiceLabel", { date: formatDateTime(entry.at, locale) })}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {t("invoice")}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-danger-700 self-center text-[12px] font-semibold">
          {t("invoiceFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </>
  );
}

function EntryActions({
  supplierId,
  entry,
}: {
  supplierId: string | undefined;
  entry: AccountEntry;
}) {
  const t = useTranslations("suppliers");
  const locale = useLocale();
  const can = useCan();
  const date = formatDateTime(entry.at, locale);

  return (
    <div className="flex justify-end gap-1">
      {entry.type === "delivery" ? <DeliveryInvoice entry={entry} /> : null}
      {supplierId !== undefined && can("suppliers", "edit") ? (
        <ActionLink
          href={supplierHref(supplierId, editDrawerOf(entry))}
          icon="pencil"
          variant="ghost"
          ariaLabel={t("account.editLabel", { date })}
        >
          {t("edit")}
        </ActionLink>
      ) : null}
      {supplierId !== undefined && can("suppliers", "delete") ? (
        <ActionLink
          href={supplierHref(supplierId, deleteDrawerOf(entry))}
          icon="trash"
          variant="ghost"
          ariaLabel={t("account.deleteLabel", { date })}
        >
          {t("delete")}
        </ActionLink>
      ) : null}
    </div>
  );
}

/** One invoice for the whole batch, whatever part of it is listed. */
function BatchInvoice({ batch, date }: { batch: string; date: string }) {
  const t = useTranslations("suppliers.account");
  const locale = useLocale();
  const [reason, setReason] = useState<string>();
  const { loading, failed, preview, open, close } = usePdfPreview(async (language) => {
    setReason(undefined);
    const ids = await getBatchDeliveryIds(batch);

    if (ids === undefined || ids.length === 0) return undefined;

    const result = await getDeliveriesInvoice(ids, language, t("invoicesFileName", { language }));

    if (result.ok) return result.pdf;

    setReason(result.reason);
    return undefined;
  });

  return (
    <div className="flex justify-end gap-1">
      <ActionButton
        icon="file-type-pdf"
        variant="ghost"
        busy={loading}
        ariaLabel={t("batchInvoiceLabel", { date })}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {t("batchInvoice")}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-danger-700 self-center text-[12px] font-semibold">
          {reason ?? t("invoiceFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </div>
  );
}

function typeLabelKey(entry: AccountEntry) {
  if (entry.isInitial) return "initial";

  return entry.type;
}

type SupplierAccountTableProps = {
  supplierId?: string;
  entries: readonly AccountEntry[];
  filter?: ReactNode;
};

export function SupplierAccountTable({ supplierId, entries, filter }: SupplierAccountTableProps) {
  const t = useTranslations("suppliers.account");
  const locale = useLocale();
  const resourceName = useResourceName();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const deliveries = entries.filter((entry) => entry.type === "delivery");
  // Only those still listed: one deleted, or outside the period now shown, is dropped.
  const chosen = deliveries.filter((entry) => selected.has(entry.id));
  // An unknown project is left to the backend, which refuses a mix.
  const chosenProjects = new Set(chosen.flatMap((entry) => entry.projectId ?? []));
  const mixedProjects = chosenProjects.size > 1;
  const tooMany = chosen.length > INVOICE_MAX_DELIVERIES;
  const toggle = (id: string) => {
    const next = new Set(selected);

    if (!next.delete(id)) next.add(id);

    setSelected(next);
  };
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggleBatch = (batch: string) => {
    const next = new Set(opened);

    if (!next.delete(batch)) next.add(batch);

    setOpened(next);
  };
  // A group reads "first – last" when its dates differ.
  const datesOf = (lines: readonly AccountEntry[]) =>
    [...new Set(oldestFirst(lines).map((line) => formatDateTime(line.at, locale)))]
      .filter((_, index, all) => index === 0 || index === all.length - 1)
      .join(" – ");
  const sharedBy = (lines: readonly AccountEntry[], read: (line: AccountEntry) => string) => {
    const values = new Set(lines.map(read));

    return values.size === 1 ? [...values][0] : undefined;
  };
  const amountOf = (entry: AccountEntry) =>
    entry.type === "delivery" ? -entry.amount : entry.amount;
  const note = (text: string | undefined) =>
    text === undefined || text === "" ? (
      "—"
    ) : (
      <span dir="auto" title={text} className="block truncate">
        {text}
      </span>
    );
  const columns: DataColumn<AccountRow>[] = [
    {
      key: "date",
      header: t("columns.date"),
      className: "text-ink-muted font-semibold",
      cell: (row) =>
        row.kind === "entry" ? (
          <span className={cn(row.grouped && "ps-6")}>{formatDateTime(row.entry.at, locale)}</span>
        ) : (
          <button
            type="button"
            aria-expanded={opened.has(row.batch)}
            onClick={() => toggleBatch(row.batch)}
            className="text-ink flex cursor-pointer items-center gap-1.5 font-bold"
          >
            <Icon
              name="chevron-down"
              className={cn("h-4 w-4", !opened.has(row.batch) && "-rotate-90 rtl:rotate-90")}
            />
            {datesOf(row.entries)}
          </button>
        ),
    },
    {
      key: "type",
      header: t("columns.type"),
      cell: (row) => (
        <StatusBadge
          label={t(row.kind === "entry" ? `types.${typeLabelKey(row.entry)}` : "types.delivery")}
        />
      ),
    },
    {
      key: "resource",
      header: t("columns.resource"),
      className: "text-ink font-semibold",
      cell: (row) => {
        if (row.kind === "group") return t("batchCount", { count: row.entries.length });

        const { resource, quantity } = row.entry;

        return resource === undefined || quantity === undefined
          ? "—"
          : `${resourceName(resource)} · ${formatQuantity(quantity, locale)}`;
      },
    },
    {
      key: "amount",
      header: t("columns.amount"),
      align: "end",
      className: "text-ink font-bold",
      cell: (row) =>
        formatMoney(
          row.kind === "entry"
            ? amountOf(row.entry)
            : row.entries.reduce((total, line) => total + amountOf(line), 0),
          locale,
        ),
    },
    {
      key: "balance",
      header: t("columns.balance"),
      align: "end",
      className: "text-ink font-bold",
      // A group's is the balance after all of it, with any line counted in between.
      cell: (row) => (
        <BalanceAmount
          balance={
            row.kind === "entry"
              ? row.entry.balance
              : (oldestFirst(row.entries).at(-1)?.balance ?? 0)
          }
        />
      ),
    },
    {
      key: "note",
      header: t("columns.note"),
      className: "text-ink-muted max-w-60 font-semibold",
      cell: (row) =>
        note(row.kind === "entry" ? row.entry.note : sharedBy(row.entries, (line) => line.note)),
    },
    {
      key: "by",
      header: t("columns.by"),
      className: "text-ink font-semibold",
      cell: (row) => (
        <span dir="auto">
          {(row.kind === "entry"
            ? row.entry.byName
            : sharedBy(row.entries, (line) => line.byName ?? "")) || "—"}
        </span>
      ),
    },
  ];

  columns.push({
    key: "actions",
    header: t("columns.actions"),
    hideHeader: true,
    align: "end",
    interactive: true,
    cell: (row) =>
      row.kind === "entry" ? (
        <EntryActions supplierId={supplierId} entry={row.entry} />
      ) : (
        <BatchInvoice batch={row.batch} date={datesOf(row.entries)} />
      ),
  });

  return (
    <div className="flex flex-col gap-3">
      {deliveries.length === 0 ? null : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-96">
            <MultiSelect
              id="invoice-deliveries"
              label={t("invoiceDeliveries")}
              allLabel={t("chooseDeliveries")}
              options={deliveries.map((entry) => ({
                value: entry.id,
                label: [
                  formatDateTime(entry.at, locale),
                  entry.resource === undefined ? undefined : resourceName(entry.resource),
                  entry.quantity === undefined ? undefined : formatQuantity(entry.quantity, locale),
                ]
                  .filter(Boolean)
                  .join(" · "),
              }))}
              chosen={chosen.map((entry) => entry.id)}
              onToggle={toggle}
            />
          </div>
          <DeliveriesInvoice
            ids={chosen.map((entry) => entry.id)}
            label={t("selectedInvoice", { count: chosen.length })}
            disabled={chosen.length === 0 || mixedProjects || tooMany}
          />
          <p className="text-ink-muted text-[13px] font-semibold">
            {mixedProjects
              ? t("mixedProjects")
              : tooMany
                ? t("tooMany", { max: INVOICE_MAX_DELIVERIES })
                : null}
          </p>
        </div>
      )}
      <TablePanel title={t("title")} filter={filter}>
        <DataTable
          columns={columns}
          rows={accountRows(entries, opened)}
          rowKey={(row) => row.key}
          empty={t("empty")}
        />
      </TablePanel>
    </div>
  );
}
