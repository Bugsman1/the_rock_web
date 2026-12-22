import { useWatch } from "react-hook-form";
import type { UseFormRegisterReturn, UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { PHONE_PLACEHOLDER } from "@/lib/phone";
import { transportMethodKeys } from "./shipments";
import type { NewShipmentValues } from "./shipments";
import type { VehicleChoice } from "./shipmentVehicles";

export function useDriverOptions(vehicles: readonly VehicleChoice[]) {
  const t = useTranslations("shipments.form");
  const driverOptions = [
    { value: "", label: t("outsideDriver") },
    ...vehicles.map((choice) => ({
      value: choice.id,
      label:
        choice.plateNumber === ""
          ? choice.name
          : t("vehicleOption", { name: choice.name, plate: choice.plateNumber }),
    })),
  ];

  return {
    driverOptions,
    driverName: (id: string) =>
      driverOptions.find((option) => option.value === id)?.label ?? t("outsideDriver"),
  };
}

type ShipmentDriverFieldsProps = {
  form: UseFormReturn<NewShipmentValues>;
  vehicles: readonly VehicleChoice[];
  locked: boolean;
};

export function ShipmentDriverFields({ form, vehicles, locked }: ShipmentDriverFieldsProps) {
  const t = useTranslations("shipments.form");
  const transports = useTranslations("shipments.transportMethods");
  const { register, formState, control } = form;
  const { errors } = formState;
  const [vehicle, passengersTransportMethod, passengersVehicle] = useWatch({
    control,
    name: ["vehicle", "passengersTransportMethod", "passengersVehicle"],
  });
  const travelApart = passengersTransportMethod !== "";
  const { driverOptions, driverName } = useDriverOptions(vehicles);

  if (locked) {
    return (
      <>
        <ReadOnlyField label={t("driver")} value={driverName(vehicle)} />
        <ReadOnlyField
          label={t("passengersTransportMethod")}
          value={travelApart ? transports(passengersTransportMethod) : t("sameVehicle")}
        />
        {travelApart ? (
          <ReadOnlyField label={t("passengersDriver")} value={driverName(passengersVehicle)} />
        ) : null}
      </>
    );
  }

  return (
    <>
      <Select
        id="vehicle"
        label={t("driver")}
        options={driverOptions}
        error={errors.vehicle?.message}
        {...register("vehicle")}
      />

      <Select
        id="passengersTransportMethod"
        label={t("passengersTransportMethod")}
        options={[
          { value: "", label: t("sameVehicle") },
          ...transportMethodKeys.map((key) => ({ value: key, label: transports(key) })),
        ]}
        error={errors.passengersTransportMethod?.message}
        {...register("passengersTransportMethod")}
      />

      {travelApart ? (
        <Select
          id="passengersVehicle"
          label={t("passengersDriver")}
          options={driverOptions}
          error={errors.passengersVehicle?.message}
          {...register("passengersVehicle")}
        />
      ) : null}
    </>
  );
}

type TransportContactFieldsProps = {
  idPrefix: string;
  agency: UseFormRegisterReturn;
  phone: UseFormRegisterReturn;
  agencyError: string | undefined;
  phoneError: string | undefined;
};

export function TransportContactFields({
  idPrefix,
  agency,
  phone,
  agencyError,
  phoneError,
}: TransportContactFieldsProps) {
  const t = useTranslations("shipments.form");

  return (
    <>
      <TextField
        id={`${idPrefix}transportAgency`}
        label={t("transportAgency")}
        autoComplete="off"
        error={agencyError}
        {...agency}
      />
      <TextField
        id={`${idPrefix}driverPhone`}
        type="tel"
        inputMode="tel"
        dir="ltr"
        label={t("driverPhone")}
        autoComplete="off"
        placeholder={PHONE_PLACEHOLDER}
        error={phoneError}
        {...phone}
      />
    </>
  );
}
