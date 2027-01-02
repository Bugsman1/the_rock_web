import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextArea, TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { formatMoney } from "@/lib/format";
import { BAG_STEP } from "@/lib/grinding";
import { parks } from "@/lib/parks";
import type { Park } from "@/lib/parks";
import { arrivalFormValues, createArrivalSchema } from "./shipmentArrivals";
import type { ArrivalValues, ShipmentArrival } from "./shipmentArrivals";
import { bagsCost, hasBags, transportMethodKeys, transportTotal } from "./shipments";
import { saveArrival } from "./shipmentsApi";
import { TransportContactFields, useDriverOptions } from "./ShipmentDriverFields";
import { withCurrentVehicles } from "./shipmentVehicles";
import type { VehicleChoice } from "./shipmentVehicles";

const arrivalFields: readonly (keyof ArrivalValues)[] = [
  "bagCount",
  "transportMethod",
  "vehicle",
  "taxPerBag",
  "bagFare",
  "passengerCount",
  "passengerFare",
  "unloadingFare",
  "transportAgency",
  "driverPhone",
  "notes",
  "park",
];

function isArrivalField(value: string): value is keyof ArrivalValues {
  return arrivalFields.some((field) => field === value);
}

type ArrivalFormProps = {
  shipmentId: string;
  arrival: ShipmentArrival | undefined;
  /** The shipment's unloading price per bag, charged when the arrival has none of its own. */
  shipmentUnloadingFare: number | undefined;
  vehicles: readonly VehicleChoice[];
  /** The project has unloading parks: the arrival says which one it went to. */
  hasParks?: boolean;
  currentPark?: Park | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

export function ArrivalForm({
  shipmentId,
  arrival,
  shipmentUnloadingFare,
  vehicles,
  hasParks = false,
  currentPark,
  onSaved,
  onCancel,
}: ArrivalFormProps) {
  const t = useTranslations("shipments.form");
  const arrivals = useTranslations("shipments.arrivals");
  const transports = useTranslations("shipments.transportMethods");
  const parkNames = useTranslations("parks");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const paid = arrival?.paid ?? 0;
  const { driverOptions, driverName } = useDriverOptions(
    withCurrentVehicles(vehicles, [arrival?.vehicle]),
  );

  const schema = useMemo(
    () =>
      createArrivalSchema(
        {
          required: common("validation.required"),
          bagCountInvalid: t("errors.bagCountInvalid"),
          amountInvalid: t("errors.amountInvalid"),
          passengerCountInvalid: t("errors.passengerCountInvalid"),
          passengerFareRequired: t("errors.passengerFareRequired"),
          totalBelowPaid: t("errors.totalBelowPaid", { paid: formatMoney(paid, locale) }),
          taxAboveFare: t("errors.taxAboveFare"),
          phoneInvalid: common("validation.phoneInvalid"),
        },
        paid,
      ),
    [t, common, paid, locale],
  );

  const { control, register, handleSubmit, formState, setError } = useForm<ArrivalValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: arrivalFormValues(arrival, currentPark),
  });
  const { errors } = formState;
  const values = useWatch({ control });
  const costs = {
    bagCount: values.bagCount ?? Number.NaN,
    bagFare: values.bagFare ?? Number.NaN,
    passengerCount: values.passengerCount ?? Number.NaN,
    passengerFare: values.passengerFare ?? Number.NaN,
  };
  const vehicle = values.vehicle ?? "";
  const ownUnloadingFare = values.unloadingFare ?? Number.NaN;
  const unloadingFare = Number.isNaN(ownUnloadingFare)
    ? (shipmentUnloadingFare ?? Number.NaN)
    : ownUnloadingFare;

  async function onSubmit(submitted: ArrivalValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await saveArrival(
      arrival === undefined ? { shipmentId } : { arrivalId: arrival.id },
      submitted,
      hasParks,
    );

    if (result.ok) {
      toast(toasts(arrival === undefined ? "arrivalAdded" : "arrivalUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isArrivalField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  function money(amount: number) {
    return formatMoney(amount, locale);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="arrival-bagCount"
          type="number"
          min={0}
          step={BAG_STEP}
          inputMode="decimal"
          label={t("bagCount")}
          error={errors.bagCount?.message}
          {...register("bagCount", { valueAsNumber: true })}
        />

        <Select
          id="arrival-transportMethod"
          label={t("transportMethod")}
          required
          options={transportMethodKeys.map((key) => ({ value: key, label: transports(key) }))}
          error={errors.transportMethod?.message}
          {...register("transportMethod")}
        />

        {paid > 0 ? (
          <ReadOnlyField label={t("driver")} value={driverName(vehicle)} />
        ) : (
          <Select
            id="arrival-vehicle"
            label={t("driver")}
            options={driverOptions}
            error={errors.vehicle?.message}
            {...register("vehicle")}
          />
        )}

        <TransportContactFields
          idPrefix="arrival-"
          agency={register("transportAgency")}
          phone={register("driverPhone")}
          agencyError={errors.transportAgency?.message}
          phoneError={errors.driverPhone?.message}
        />

        <TextField
          id="arrival-bagFare"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          label={t("bagFare")}
          required={hasBags(costs.bagCount)}
          error={errors.bagFare?.message}
          {...register("bagFare", { valueAsNumber: true })}
        />

        {vehicle === "" ? null : (
          <>
            <TextField
              id="arrival-taxPerBag"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("taxPerBag")}
              error={errors.taxPerBag?.message}
              {...register("taxPerBag", { valueAsNumber: true })}
            />
            <ReadOnlyField
              label={t("taxesTotal")}
              value={money(bagsCost(costs.bagCount, values.taxPerBag ?? Number.NaN))}
            />
          </>
        )}

        <TextField
          id="arrival-passengerCount"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          label={t("passengerCount")}
          error={errors.passengerCount?.message}
          {...register("passengerCount", { valueAsNumber: true })}
        />

        <TextField
          id="arrival-passengerFare"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          label={t("passengerFare")}
          error={errors.passengerFare?.message}
          {...register("passengerFare", { valueAsNumber: true })}
        />

        <div className="sm:col-span-2">
          <ReadOnlyField
            label={t("transportTotal")}
            value={money(transportTotal(costs))}
            emphasis
          />
        </div>

        <TextField
          id="arrival-unloadingFare"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          label={t("unloadingFare")}
          placeholder={shipmentUnloadingFare?.toString()}
          error={errors.unloadingFare?.message}
          {...register("unloadingFare", { valueAsNumber: true })}
        />

        <ReadOnlyField
          label={t("unloadingTotal")}
          value={money(bagsCost(costs.bagCount, unloadingFare))}
        />

        {hasParks ? (
          <div className="sm:col-span-2">
            <Select
              id="arrival-park"
              label={t("park")}
              placeholder={t("parkPlaceholder")}
              options={parks.map((value) => ({ value, label: parkNames(value) }))}
              error={errors.park?.message}
              {...register("park")}
            />
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <TextArea
            id="arrival-notes"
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
        submitIcon={arrival === undefined ? "plus" : "circle-check"}
        submitLabel={arrival === undefined ? arrivals("submit") : t("saveChanges")}
        savingLabel={arrivals("saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
