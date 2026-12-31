import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { CashStatusBadge } from "@/components/cash/CashStatusBadge";
import { ActionLink } from "@/components/ui/ActionLink";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { DataTable } from "@/components/ui/DataTable";
import { FilterChips } from "@/components/ui/FilterChips";
import { PdfButton } from "@/components/ui/PdfPreview";
import { TablePager, useTablePages } from "@/components/ui/Pagination";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { StatusBadge, TablePanel } from "@/components/ui/TablePanel";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { useCan } from "@/lib/accessContext";
import type { Page } from "@/lib/api/pagination";
import type { CashStatus } from "@/lib/cashTransactions";
import { formatMoney, formatQuantity } from "@/lib/format";
import { createReturnSchema, isReturnEditable } from "./accounting";
import type { AccountingDrawer, ReturnsFilter, ReturnValues, ShipmentReturn } from "./accounting";
import { getCostsNotReturnedPdf, getReturnsPage, saveReturn } from "./accountingApi";

function ReturnStatus({ status }: { status: CashStatus | undefined }) {
  const t = useTranslations("accounting.shipmentReturns");
  return status === undefined ? (
    <StatusBadge label={t("notEntered")} />
  ) : (
    <CashStatusBadge status={status} />
  );
}

const returnsFilters: readonly ReturnsFilter[] = ["all", "waiting", "costsNotReturned"];

type ReturnsPanelProps = {
  project: string;
  firstPages: Readonly<Record<ReturnsFilter, Page<ShipmentReturn>>>;
  hrefOf: (drawer: AccountingDrawer) => string;
};

export function ReturnsPanel({ project, firstPages, hrefOf }: ReturnsPanelProps) {
  const t = useTranslations("accounting.shipmentReturns");
  const [filter, setFilter] = useState<ReturnsFilter>("all");
  const first = firstPages[filter];
  const pages = useTablePages(first.items, first.total, [project, filter], (page) =>
    getReturnsPage(project, page, filter).then((next) => next.items),
  );
  const locale = useLocale();
  const canEnter = useCan()("accounting", "edit");
  const money = (amount: number | undefined) =>
    amount === undefined ? "—" : formatMoney(amount, locale);
  const columns: DataColumn<ShipmentReturn>[] = [
    {
      key: "settlement",
      header: t("settlement"),
      className: "text-ink font-semibold",
      cell: (row) => <span dir="ltr">{row.settlementNumber}</span>,
    },
    {
      key: "shipment",
      header: t("shipment"),
      className: "text-ink font-bold",
      cell: (row) => <span dir="ltr">{row.shipmentNumber}</span>,
    },
    {
      key: "customer",
      header: t("customer"),
      className: "text-ink font-semibold",
      cell: (row) => <span dir="auto">{row.customerName}</span>,
    },
    {
      key: "phone",
      header: t("phone"),
      className: "text-ink-muted font-semibold",
      cell: (row) => <span dir="ltr">{row.customerPhone}</span>,
    },
    {
      key: "gold",
      header: t("gold"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (row) => formatQuantity(row.goldWithoutMercury, locale),
    },
    {
      key: "cost",
      header: t("cost"),
      align: "end",
      className: "text-ink font-bold",
      cell: (row) => money(row.totalCost),
    },
    {
      key: "return",
      header: t("return"),
      align: "end",
      className: "text-ink font-bold",
      cell: (row) => money(row.returnAmount),
    },
    {
      key: "loss",
      header: t("loss"),
      align: "end",
      className: "font-bold",
      cell: (row) => (
        <span className={(row.loss ?? 0) > 0 ? "text-danger-700" : "text-ink"}>
          {money(row.loss)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("status"),
      cell: (row) => <ReturnStatus status={row.cashStatus} />,
    },
    {
      key: "profit",
      header: t("profit"),
      align: "end",
      className: "text-ink font-bold",
      cell: (row) => money(row.profit),
    },
    {
      key: "profitStatus",
      header: t("profitStatus"),
      cell: (row) =>
        row.profitCashStatus === undefined ? (
          "—"
        ) : (
          <CashStatusBadge status={row.profitCashStatus} />
        ),
    },
  ];

  if (canEnter) {
    columns.push({
      key: "actions",
      header: t("enter"),
      hideHeader: true,
      align: "end",
      cell: (row) =>
        isReturnEditable(row) ? (
          <ActionLink
            href={hrefOf({ kind: "return", settlement: row.settlement, shipment: row.shipment })}
            icon="pencil"
            variant="ghost"
            ariaLabel={t(row.returnAmount === undefined ? "enterLabel" : "changeLabel", {
              shipment: row.shipmentNumber,
            })}
          >
            {t(row.returnAmount === undefined ? "enter" : "change")}
          </ActionLink>
        ) : null,
    });
  }

  return (
    <TablePanel
      title={t("title")}
      action={
        filter === "costsNotReturned" && first.total > 0 ? (
          <PdfButton
            load={(language) =>
              getCostsNotReturnedPdf(project, language, t("pdfFileName", { language }))
            }
            label={t("pdf")}
            ariaLabel={t("pdfLabel")}
            failedMessage={t("pdfFailed")}
          />
        ) : null
      }
      filter={
        <FilterChips
          label={t("filters.label")}
          value={filter}
          onChange={setFilter}
          chips={returnsFilters.map((value) => ({
            value,
            label: t(`filters.${value}`),
            count: firstPages[value].total,
          }))}
        />
      }
    >
      <DataTable
        columns={columns}
        rows={pages.rows}
        rowKey={(row) => `${row.settlement}-${row.shipment}`}
        empty={t("empty")}
      />
      <TablePager control={pages} />
    </TablePanel>
  );
}

type ReturnFormProps = {
  entry: ShipmentReturn;
  onClose: () => void;
};

function ReturnForm({ entry, onClose }: ReturnFormProps) {
  const t = useTranslations("accounting.shipmentReturns");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const schema = useMemo(() => createReturnSchema({ returnInvalid: t("returnInvalid") }), [t]);
  const { register, handleSubmit, formState, setError } = useForm<ReturnValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { returnAmount: entry.returnAmount ?? Number.NaN },
  });

  async function onSubmit(values: ReturnValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();
    const result = await saveReturn(entry.settlement, entry.shipment, values);

    if (result.ok) {
      toast(toasts("returnSaved"));
      onClose();
      return;
    }

    if (result.fieldErrors.returnAmount !== undefined) {
      setError("returnAmount", { message: result.fieldErrors.returnAmount });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <ReadOnlyField label={t("customer")} value={entry.customerName} />
      <ReadOnlyField label={t("cost")} value={formatMoney(entry.totalCost, locale)} emphasis />
      <TextField
        id="shipment-return"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        label={t("return")}
        required
        error={formState.errors.returnAmount?.message}
        {...register("returnAmount", { valueAsNumber: true })}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="circle-check"
        submitLabel={t("save")}
        savingLabel={t("saving")}
        cancelLabel={common("cancel")}
        onCancel={onClose}
      />
    </form>
  );
}

export function ReturnDrawer({
  entry,
  onClose,
}: {
  entry: ShipmentReturn | undefined;
  onClose: () => void;
}) {
  const t = useTranslations("accounting.shipmentReturns");
  const common = useTranslations("common");

  return (
    <Drawer
      open={entry !== undefined}
      title={entry === undefined ? "" : t("formTitle", { shipment: entry.shipmentNumber })}
      closeLabel={common("close")}
      onClose={onClose}
    >
      {entry === undefined ? null : (
        <ReturnForm key={`${entry.settlement}-${entry.shipment}`} entry={entry} onClose={onClose} />
      )}
    </Drawer>
  );
}
