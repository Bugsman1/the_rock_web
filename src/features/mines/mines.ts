import { z } from "zod";
import { accountStatementFromApi, accountTransactionToApi } from "@/lib/accountStatement";
import type { AccountStatement, AccountTransactionValues } from "@/lib/accountStatement";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";

const NAME_MAX_LENGTH = 150;
const LATITUDE_LIMIT = 90;
const LONGITUDE_LIMIT = 180;
const COORDINATE_DECIMALS = 6;

export type Mine = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  openingBalance: number;
  income: number;
  expense: number;
  balance: number;
};

export function mineFromApi(mine: ApiSchema<"Mine">): Mine {
  return {
    id: String(mine.id),
    name: mine.name,
    latitude: fromDecimal(mine.latitude),
    longitude: fromDecimal(mine.longitude),
    openingBalance: fromDecimal(mine.opening_balance ?? "0"),
    income: fromDecimal(mine.total_income),
    expense: fromDecimal(mine.total_expense),
    balance: fromDecimal(mine.balance),
  };
}

export function coordinatesOf({ latitude, longitude }: Pick<Mine, "latitude" | "longitude">) {
  return `${String(latitude)}, ${String(longitude)}`;
}

export function mineStatementFromApi(statement: ApiSchema<"MineStatement">): AccountStatement {
  return accountStatementFromApi(statement, () => true);
}

function coordinate(limit: number, message: string) {
  return z.number({ error: message }).min(-limit, message).max(limit, message);
}

export function createMineSchema(messages: {
  required: string;
  latitudeInvalid: string;
  longitudeInvalid: string;
  amountInvalid: string;
}) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(NAME_MAX_LENGTH),
    latitude: coordinate(LATITUDE_LIMIT, messages.latitudeInvalid),
    longitude: coordinate(LONGITUDE_LIMIT, messages.longitudeInvalid),
    openingBalance: z.number({ error: messages.amountInvalid }),
  });
}

export type MineValues = z.infer<ReturnType<typeof createMineSchema>>;

const mineFields: readonly (keyof MineValues)[] = [
  "name",
  "latitude",
  "longitude",
  "openingBalance",
];

export function isMineField(value: string): value is keyof MineValues {
  return mineFields.some((field) => field === value);
}

export function mineToApi({ name, latitude, longitude, openingBalance }: MineValues) {
  return {
    name: name.trim(),
    latitude: latitude.toFixed(COORDINATE_DECIMALS),
    longitude: longitude.toFixed(COORDINATE_DECIMALS),
    opening_balance: toMoneyDecimal(openingBalance),
  };
}

export function mineErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof MineValues> {
  return {
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.latitude === undefined ? {} : { latitude: errors.latitude }),
    ...(errors.longitude === undefined ? {} : { longitude: errors.longitude }),
    ...(errors.opening_balance === undefined ? {} : { openingBalance: errors.opening_balance }),
  };
}

export function mineTransactionToApi(
  mine: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
) {
  return { mine: Number(mine), ...accountTransactionToApi(values, at) };
}
