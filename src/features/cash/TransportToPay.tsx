import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { PanelError, TablePanel } from "@/components/ui/TablePanel";
import { TextArea, TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { errorKind } from "@/lib/api/client";
import type { Loaded } from "@/lib/api/client";
import { combineDateAndTime, nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { ShipmentRecord } from "@/lib/shipments";
import { payTransport } from "./cashApi";
import { amountLeftAfter, createPaymentSchema } from "./transportPayments";
import type { PaymentValues } from "./transportPayments";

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

const paymentFields: readonly (keyof PaymentValues)[] = ["amount", "date", "time", "notes"];

function isPaymentField(value: string): value is keyof PaymentValues {
  return paymentFields.some((field) => field === value);
}

type PayTransportFormProps = {
  shipment: ShipmentRecord;
  onSaved: () => void;
  onCancel: () => void;
};

export function PayTransportForm({ shipment, onSaved, onCancel }: PayTransportFormProps) {
  const t = useTranslations("cash.transport.form");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const amountLeft = shipment.amountLeft;

  const schema = useMemo(
    () =>
      createPaymentSchema(
        {
          required: common("validation.required"),
          dateInvalid: common("validation.dateInvalid"),
          timeInvalid: common("validation.timeInvalid"),
          amountInvalid: t("errors.amountInvalid"),
          amountTooHigh: t("errors.amountTooHigh", { left: formatMoney(amountLeft, locale) }),
        },
        amountLeft,
      ),
    [t, common, locale, amountLeft],
  );

  const { control, register, handleSubmit, formState, setError, trigger } = useForm<PaymentValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      amount: Number.NaN,
      date: todayAsInputValue(),
      time: nowAsTimeValue(),
      notes: "",
    },
  });

  const { errors } = formState;
  const amount = useWatch({ control, name: "amount" });
  const leftAfter = amountLeftAfter(amountLeft, amount);

  async function onSubmit(values: PaymentValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const paidAt = combineDateAndTime(values.date, values.time);

    if (paidAt === undefined) {
      saveFailure.fail();
      return;
    }

    const result = await payTransport(shipment.id, values, paidAt);

    if (result.ok) {
      toast(toasts("paymentAdded"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isPaymentField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            id="payment-amount"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("amount")}
            required
            error={errors.amount?.message}
            {...register("amount", {
              valueAsNumber: true,
              onChange: (event: { target: { value: string } }) => {
                if (Number(event.target.value) > amountLeft || errors.amount !== undefined) {
                  void trigger("amount");
                }
              },
            })}
          />
        </div>

        <ReadOnlyField label={t("leftNow")} value={formatMoney(amountLeft, locale)} />
        <ReadOnlyField
          label={t("leftAfter")}
          value={leftAfter === undefined ? "—" : formatMoney(leftAfter, locale)}
          emphasis={leftAfter !== undefined}
        />

        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <DateField
              id="payment-date"
              label={t("date")}
              required
              pickerLabel={common("openCalendar")}
              placeholder={common("datePlaceholder")}
              error={errors.date?.message}
              {...field}
            />
          )}
        />

        <Controller
          control={control}
          name="time"
          render={({ field }) => (
            <TimeField
              id="payment-time"
              label={t("time")}
              required
              placeholder={common("timePlaceholder")}
              error={errors.time?.message}
              {...field}
            />
          )}
        />

        <div className="sm:col-span-2">
          <TextArea
            id="payment-notes"
            label={t("notes")}
            rows={2}
            error={errors.notes?.message}
            {...register("notes")}
          />
        </div>
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="plus"
        submitLabel={t("submit")}
        savingLabel={t("saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
