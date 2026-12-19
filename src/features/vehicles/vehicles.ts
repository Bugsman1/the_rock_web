import { z } from "zod";
import { accountStatementFromApi, accountTransactionToApi } from "@/lib/accountStatement";
import type { AccountStatement, AccountTransactionValues } from "@/lib/accountStatement";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";

const NAME_MAX_LENGTH = 100;
const PLATE_MAX_LENGTH = 30;

export type Vehicle = {
  id: string;
  name: string;
  plate: string;
  openingBalance: number;
  income: number;
  expense: number;
  balance: number;
};

export function vehicleFromApi(vehicle: ApiSchema<"Vehicle">): Vehicle {
  return {
    id: String(vehicle.id),
    name: vehicle.name,
    plate: vehicle.plate_number,
    openingBalance: fromDecimal(vehicle.opening_balance ?? "0"),
    income: fromDecimal(vehicle.total_income),
    expense: fromDecimal(vehicle.total_expense),
    balance: fromDecimal(vehicle.balance),
  };
}

export function vehicleStatementFromApi(
  statement: ApiSchema<"VehicleStatement">,
): AccountStatement {
  return accountStatementFromApi(
    statement,
    (line) => line.shipment_payment === null && line.shipment === null,
  );
}

export function createVehicleSchema(messages: { required: string; amountInvalid: string }) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(NAME_MAX_LENGTH),
    plate: z.string().trim().min(1, messages.required).max(PLATE_MAX_LENGTH),
    openingBalance: z.union([z.nan(), z.number()], { error: messages.amountInvalid }),
  });
}

export type VehicleValues = z.infer<ReturnType<typeof createVehicleSchema>>;

const vehicleFields: readonly (keyof VehicleValues)[] = ["name", "plate", "openingBalance"];

export function isVehicleField(value: string): value is keyof VehicleValues {
  return vehicleFields.some((field) => field === value);
}

export function vehicleToApi({ name, plate, openingBalance }: VehicleValues) {
  return {
    name: name.trim(),
    plate_number: plate.trim(),
    opening_balance: toMoneyDecimal(Number.isNaN(openingBalance) ? 0 : openingBalance),
  };
}

export function vehicleErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof VehicleValues> {
  return {
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.plate_number === undefined ? {} : { plate: errors.plate_number }),
    ...(errors.opening_balance === undefined ? {} : { openingBalance: errors.opening_balance }),
  };
}

export function vehicleTransactionToApi(
  vehicle: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
) {
  return { vehicle: Number(vehicle), ...accountTransactionToApi(values, at) };
}
