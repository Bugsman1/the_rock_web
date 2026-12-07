import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TablePanel } from "@/components/ui/TablePanel";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { ChangeTypeCell } from "./ResourceHistoryTable";
import { createPurchasePaymentSchema } from "./resourcePurchases";
import type { PurchasePaymentValues } from "./resourcePurchases";
import type { ResourceChange } from "./resources";
import { payPurchase } from "./resourcesApi";

type UnpaidPurchasesProps = {
  purchases: readonly ResourceChange[];
  payHref: ((purchase: ResourceChange) => string) | undefined;
};

export function UnpaidPurchases({ purchases, payHref }: UnpaidPurchasesProps) {
  const t = useTranslations("inventory");
  const locale = useLocale();
  const columns: DataColumn<ResourceChange>[] = [
    {
      key: "at",
      header: t("fields.changedAt"),
      className: "text-ink-muted font-semibold",
      cell: (purchase) => formatDateTime(purchase.at, locale),
    },
    {
      key: "type",
      header: t("fields.changeType"),
      cell: (purchase) => <ChangeTypeCell change={purchase} />,
    },
    {
      key: "quantity",
      header: t("fields.quantity"),
      align: "end",
      className: "text-ink font-bold",
      cell: (purchase) => formatQuantity(purchase.quantity, locale),
    },
    {
      key: "price",
      header: t("fields.price"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (purchase) =>
        purchase.price === undefined ? "—" : formatMoney(purchase.price, locale),
    },
    {
      key: "by",
      header: t("fields.changedBy"),
      className: "text-ink font-semibold",
      cell: (purchase) => <span dir="auto">{purchase.byName === "" ? "—" : purchase.byName}</span>,
    },
    ...(payHref === undefined
      ? []
      : [
          {
            key: "pay",
            header: t("fields.action"),
            align: "end" as const,
            cell: (purchase: ResourceChange) => (
              <ActionLink
                href={payHref(purchase)}
                icon="receipt"
                variant="ghost"
                ariaLabel={t("purchases.payLabel", { date: formatDateTime(purchase.at, locale) })}
              >
                {t("purchases.pay")}
              </ActionLink>
            ),
          },
        ]),
  ];

  return (
    <TablePanel title={t("purchases.title")}>
      <DataTable
        columns={columns}
        rows={purchases}
        rowKey={(purchase) => purchase.id}
        empty={t("purchases.empty")}
      />
    </TablePanel>
  );
}

type PayPurchaseFormProps = {
  resourceId: string;
  purchase: ResourceChange;
  onSaved: () => void;
  onCancel: () => void;
};

export function PayPurchaseForm({ resourceId, purchase, onSaved, onCancel }: PayPurchaseFormProps) {
  const t = useTranslations("inventory");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const schema = useMemo(
    () => createPurchasePaymentSchema({ priceAboveZero: t("errors.priceAboveZero") }, purchase),
    [t, purchase],
  );

  const { register, handleSubmit, formState, setError } = useForm<PurchasePaymentValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { price: Number.NaN },
  });

  async function onSubmit(values: PurchasePaymentValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await payPurchase(resourceId, purchase, values, idempotencyKey);

    if (result.ok) {
      toast(toasts("purchasePaid"));
      onSaved();
      return;
    }

    if (result.fieldErrors.price !== undefined) {
      setError("price", { message: result.fieldErrors.price });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <ReadOnlyField label={t("fields.changedAt")} value={formatDateTime(purchase.at, locale)} />
        <ReadOnlyField
          label={t("fields.quantity")}
          value={formatQuantity(purchase.quantity, locale)}
        />
        <div className="sm:col-span-2">
          {purchase.price === undefined ? (
            <TextField
              id="purchase-price"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("fields.purchasePrice")}
              required
              error={formState.errors.price?.message}
              {...register("price", { valueAsNumber: true })}
            />
          ) : (
            <ReadOnlyField
              label={t("fields.purchasePrice")}
              value={formatMoney(purchase.price, locale)}
              emphasis
            />
          )}
        </div>
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="receipt"
        submitLabel={t("purchases.paySubmit")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
