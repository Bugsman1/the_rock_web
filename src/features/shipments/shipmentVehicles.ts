import type { ApiSchema } from "@/lib/api/client";
import { isRecordId } from "@/lib/projects";

export type VehicleChoice = {
  id: string;
  name: string;
  plateNumber: string;
};

export function vehicleChoiceFromApi(vehicle: ApiSchema<"ShipmentVehicleChoice">): VehicleChoice {
  return { id: String(vehicle.id), name: vehicle.name, plateNumber: vehicle.plate_number };
}

export function withCurrentVehicles(
  choices: readonly VehicleChoice[],
  current: readonly ({ id: string; name: string } | undefined)[],
): readonly VehicleChoice[] {
  const missing = current.filter(
    (vehicle, index): vehicle is { id: string; name: string } =>
      vehicle !== undefined &&
      !choices.some((choice) => choice.id === vehicle.id) &&
      current.findIndex((other) => other?.id === vehicle.id) === index,
  );

  return [...choices, ...missing.map((vehicle) => ({ ...vehicle, plateNumber: "" }))];
}

export function isOutsideOrVehicle(value: string): boolean {
  return value === "" || isRecordId(value);
}

export function vehicleIdToApi(value: string): number | null {
  return value === "" ? null : Number(value);
}
