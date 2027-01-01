import { Controller, useWatch } from "react-hook-form";
import type { UseFormReturn } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { FormSection } from "@/components/ui/Cards";
import { Checkbox } from "@/components/ui/Checkbox";
import { FieldError } from "@/components/ui/FieldError";
import { ReadOnlyDateAndTime, ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextArea, TextField } from "@/components/ui/TextField";
import { BAG_STEP } from "@/lib/grinding";
import { formatMoney } from "@/lib/format";
import { parks } from "@/lib/parks";
import type { Project } from "@/lib/projects";
import {
  bagsCost,
  driversTransportTotal,
  hasBags,
  hasPassengers,
  passengersCost,
  transportMethodKeys,
  transportTotal,
} from "./shipments";
import type { NewShipmentValues } from "./shipments";
import type { VehicleChoice } from "./shipmentVehicles";
import { ShipmentDriverFields, TransportContactFields } from "./ShipmentDriverFields";

type ShipmentForm = UseFormReturn<NewShipmentValues>;

type ShipmentArrivalFieldsProps = {
  form: ShipmentForm;
  vehicles: readonly VehicleChoice[];
  driversLocked: boolean;
};

export function ShipmentArrivalFields({
  form,
  vehicles,
  driversLocked,
}: ShipmentArrivalFieldsProps) {
  const t = useTranslations("shipments.form");
  const transports = useTranslations("shipments.transportMethods");
  const { register, formState, getValues } = form;
  const { errors } = formState;

  return (
    <FormSection title={t("sections.shipment")}>
      <ReadOnlyDateAndTime
        dateLabel={t("arrivalDate")}
        timeLabel={t("arrivalTime")}
        date={getValues("arrivalDate")}
        time={getValues("arrivalTime")}
      />

      <TextField
        id="bagCount"
        type="number"
        min={0}
        step={BAG_STEP}
        inputMode="decimal"
        label={t("bagCount")}
        error={errors.bagCount?.message}
        {...register("bagCount", { valueAsNumber: true })}
      />

      <Select
        id="transportMethod"
        label={t("transportMethod")}
        required
        options={transportMethodKeys.map((key) => ({ value: key, label: transports(key) }))}
        error={errors.transportMethod?.message}
        {...register("transportMethod")}
      />

      <ShipmentDriverFields form={form} vehicles={vehicles} locked={driversLocked} />

      <TransportContactFields
        idPrefix=""
        agency={register("transportAgency")}
        phone={register("driverPhone")}
        agencyError={errors.transportAgency?.message}
        phoneError={errors.driverPhone?.message}
      />

      <TextField
        id="source"
        label={t("source")}
        required
        autoComplete="off"
        placeholder={t("sourcePlaceholder")}
        error={errors.source?.message}
        {...register("source")}
      />
    </FormSection>
  );
}

type TransportCostFieldsProps = {
  form: ShipmentForm;
  showDebt: boolean;
  showDailyCashPayment: boolean;
};

export function TransportCostFields({
  form,
  showDebt,
  showDailyCashPayment,
}: TransportCostFieldsProps) {
  const t = useTranslations("shipments.form");
  const locale = useLocale();
  const { control, register, formState } = form;
  const { errors } = formState;
  const [
    bagCount,
    bagFare,
    passengerCount,
    passengerFare,
    unloadingFare,
    vehicle,
    taxPerBag,
    passengersVehicle,
    passengersTransportMethod,
  ] = useWatch({
    control,
    name: [
      "bagCount",
      "bagFare",
      "passengerCount",
      "passengerFare",
      "unloadingFare",
      "vehicle",
      "taxPerBag",
      "passengersVehicle",
      "passengersTransportMethod",
    ],
  });
  const costs = { bagCount, bagFare, passengerCount, passengerFare };
  const total = transportTotal(costs);
  const taxes = bagsCost(bagCount, taxPerBag);
  const driversTotal = driversTransportTotal({
    ...costs,
    vehicle,
    passengersVehicle,
    passengersTransportMethod,
  });

  function money(amount: number) {
    return formatMoney(amount, locale);
  }

  return (
    <FormSection title={t("sections.transportCost")}>
      <TextField
        id="bagFare"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        label={t("bagFare")}
        required={hasBags(bagCount)}
        error={errors.bagFare?.message}
        {...register("bagFare", { valueAsNumber: true })}
      />

      <TextField
        id="passengerCount"
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        label={t("passengerCount")}
        error={errors.passengerCount?.message}
        {...register("passengerCount", { valueAsNumber: true })}
      />

      <TextField
        id="passengerFare"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        label={t("passengerFare")}
        required={hasPassengers(passengerCount)}
        error={errors.passengerFare?.message}
        {...register("passengerFare", { valueAsNumber: true })}
      />

      <ReadOnlyField label={t("bagsTransportCost")} value={money(bagsCost(bagCount, bagFare))} />

      <ReadOnlyField
        label={t("passengersTransportCost")}
        value={money(passengersCost(passengerCount, passengerFare))}
      />

      <ReadOnlyField label={t("transportTotal")} value={money(total)} emphasis />

      {showDailyCashPayment && driversTotal > 0 ? (
        <Controller
          control={control}
          name="paidFromDailyCash"
          render={({ field, fieldState }) => (
            <div className="flex flex-col gap-1">
              <Checkbox
                id="paidFromDailyCash"
                label={t("paidFromDailyCash")}
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                onBlur={field.onBlur}
              />
              <FieldError id="paidFromDailyCash-error" message={fieldState.error?.message} />
            </div>
          )}
        />
      ) : null}

      {vehicle === "" ? null : (
        <>
          <TextField
            id="taxPerBag"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("taxPerBag")}
            error={errors.taxPerBag?.message}
            {...register("taxPerBag", { valueAsNumber: true })}
          />

          <ReadOnlyField label={t("taxesTotal")} value={money(taxes)} />

          <ReadOnlyField label={t("customerTotal")} value={money(total + taxes)} emphasis />
        </>
      )}

      <TextField
        id="unloadingFare"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        label={t("unloadingFare")}
        error={errors.unloadingFare?.message}
        {...register("unloadingFare", { valueAsNumber: true })}
      />

      <ReadOnlyField label={t("unloadingTotal")} value={money(bagsCost(bagCount, unloadingFare))} />

      {showDebt ? (
        <>
          <TextField
            id="debt"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("debt")}
            error={errors.debt?.message}
            {...register("debt", { valueAsNumber: true })}
          />

          <div className="md:col-span-2">
            <TextArea
              id="debtNotes"
              label={t("debtNotes")}
              rows={2}
              error={errors.debtNotes?.message}
              {...register("debtNotes")}
            />
          </div>
        </>
      ) : null}
    </FormSection>
  );
}

type DestinationFieldsProps = {
  form: ShipmentForm;
  projects: readonly Project[];
  /** Moved between parks: its project and park change by another transfer only. */
  transferred: boolean;
};

export function DestinationFields({ form, projects, transferred }: DestinationFieldsProps) {
  const t = useTranslations("shipments.form");
  const parkNames = useTranslations("parks");
  const { register, formState, control } = form;
  const { errors } = formState;
  const [mill, park] = useWatch({ control, name: ["mill", "park"] });
  const project = projects.find((choice) => choice.id === mill);
  const hasParks = project?.hasUnloadingParks === true;

  return (
    <FormSection title={t("sections.destination")}>
      {transferred ? (
        <ReadOnlyField label={t("mill")} value={project?.name ?? "—"} />
      ) : (
        <Select
          id="mill"
          label={t("mill")}
          required
          options={projects.map((choice) => ({ value: choice.id, label: choice.name }))}
          error={errors.mill?.message}
          {...register("mill")}
        />
      )}

      {!hasParks ? null : transferred ? (
        <ReadOnlyField label={t("park")} value={park === "" ? "—" : parkNames(park)} />
      ) : (
        <Select
          id="park"
          label={t("park")}
          placeholder={t("parkPlaceholder")}
          options={parks.map((value) => ({ value, label: parkNames(value) }))}
          error={errors.park?.message}
          {...register("park")}
        />
      )}

      <div className="sm:col-span-2 lg:col-span-3">
        <TextArea
          id="notes"
          label={t("notes")}
          rows={3}
          error={errors.notes?.message}
          {...register("notes")}
        />
      </div>
    </FormSection>
  );
}
