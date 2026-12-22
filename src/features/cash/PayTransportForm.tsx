import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextArea, TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime, nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { formatMoney } from "@/lib/format";
import type { DriverPart, ShipmentRecord } from "@/lib/shipments";
import { payTransport } from "./cashApi";
import {
  amountLeftAfter,
  amountLeftFor,
  createPaymentSchema,
  FIRST_ARRIVAL,
  firstArrivalToPay,
  firstPartToPay,
} from "./transportPayments";
import type { PaymentValues } from "./transportPayments";

const driverParts: readonly DriverPart[] = ["bags", "passengers"];

const paymentFields: readonly (keyof PaymentValues)[] = [
  "arrival",
  "part",
  "amount",
  "date",
  "time",
  "notes",
];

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

  const schema = useMemo(
    () =>
      createPaymentSchema(
        {
          required: common("validation.required"),
          dateInvalid: common("validation.dateInvalid"),
          timeInvalid: common("validation.timeInvalid"),
          amountInvalid: t("errors.amountInvalid"),
          amountTooHigh: (left) => t("errors.amountTooHigh", { left: formatMoney(left, locale) }),
        },
        shipment,
      ),
    [t, common, locale, shipment],
  );

  const { control, register, handleSubmit, formState, setError, trigger } = useForm<PaymentValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      arrival: firstArrivalToPay(shipment),
      part: firstPartToPay(shipment),
      amount: Number.NaN,
      date: todayAsInputValue(),
      time: nowAsTimeValue(),
      notes: "",
    },
  });

  const { errors } = formState;
  const [arrival, part, amount] = useWatch({ control, name: ["arrival", "part", "amount"] });
  const amountLeft = amountLeftFor(shipment, arrival, part);
  const arrivalOptions = [
    ...(shipment.firstAmountLeft > 0
      ? [{ value: FIRST_ARRIVAL, label: t("arrivalOption", { number: 1 }) }]
      : []),
    ...shipment.laterArrivalsLeft
      .filter((later) => later.amountLeft > 0)
      .map((later) => ({ value: later.id, label: t("arrivalOption", { number: later.number }) })),
  ];

  function recheckAmount() {
    if (errors.amount !== undefined || !Number.isNaN(amount)) {
      void trigger("amount");
    }
  }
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
        {arrivalOptions.length > 1 ? (
          <div className="sm:col-span-2">
            <Select
              id="payment-arrival"
              label={t("arrival")}
              required
              options={arrivalOptions}
              error={errors.arrival?.message}
              {...register("arrival", { onChange: recheckAmount })}
            />
          </div>
        ) : null}
        {shipment.driversLeft === undefined || arrival !== FIRST_ARRIVAL ? null : (
          <div className="sm:col-span-2">
            <Select
              id="payment-part"
              label={t("driver")}
              required
              options={driverParts.map((driver) => ({
                value: driver,
                label: t(`drivers.${driver}`),
              }))}
              error={errors.part?.message}
              {...register("part", { onChange: recheckAmount })}
            />
          </div>
        )}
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
