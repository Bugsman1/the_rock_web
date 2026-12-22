import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { amountOrZero, roundMoney, toMoneyDecimal } from "@/lib/format";
import { NOTES_MAX_LENGTH } from "./shipments";
import { FIRST_ARRIVAL } from "./shipmentArrivals";

export function createDebtSchema(messages: { amountInvalid: string }) {
  return z.object({
    arrival: z.string(),
    amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
    notes: z.string().max(NOTES_MAX_LENGTH),
  });
}

export type DebtValues = z.infer<ReturnType<typeof createDebtSchema>>;

export function debtAfter(debt: number, added: number): number {
  return roundMoney(debt + amountOrZero(added));
}

export function debtToApi(shipmentId: string, values: DebtValues) {
  return {
    shipment: Number(shipmentId),
    arrival: values.arrival === FIRST_ARRIVAL ? null : Number(values.arrival),
    amount: toMoneyDecimal(values.amount),
    description: values.notes.trim(),
  };
}

export function debtErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof DebtValues> {
  return {
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...((errors.shipment ?? errors.non_field_errors) === undefined
      ? {}
      : { amount: errors.shipment ?? errors.non_field_errors }),
    ...(errors.description === undefined ? {} : { notes: errors.description }),
    ...(errors.arrival === undefined ? {} : { arrival: errors.arrival }),
  };
}
