import { useWatch } from "react-hook-form";
import type { UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { transportMethodKeys } from "./shipments";
import type { NewShipmentValues } from "./shipments";
import type { VehicleChoice } from "./shipmentVehicles";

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
  const driverName = (id: string) =>
    driverOptions.find((option) => option.value === id)?.label ?? t("outsideDriver");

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
