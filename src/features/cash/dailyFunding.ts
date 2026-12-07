import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { requiredIsoDate, requiredTime } from "@/lib/datetime";
import { toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";

const NOTES_MAX_LENGTH = 1000;

export function createFundingSchema(messages: {
  required: string;
  dateInvalid: string;
  timeInvalid: string;
  amountInvalid: string;
}) {
  return z.object({
    amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
    date: requiredIsoDate(messages),
    time: requiredTime(messages),
    notes: z.string().trim().max(NOTES_MAX_LENGTH),
  });
}

export type FundingValues = z.infer<ReturnType<typeof createFundingSchema>>;

const fundingFields: readonly (keyof FundingValues)[] = ["amount", "date", "time", "notes"];

export function isFundingField(value: string): value is keyof FundingValues {
  return fundingFields.some((field) => field === value);
}

export function fundingToApi(project: ProjectId, values: FundingValues, at: IsoTimestamp) {
  return {
    project: Number(project),
    amount: toMoneyDecimal(values.amount),
    funded_at: at,
    notes: values.notes.trim(),
  };
}

export function fundingErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof FundingValues> {
  return {
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...(errors.funded_at === undefined ? {} : { date: errors.funded_at }),
    ...(errors.notes === undefined ? {} : { notes: errors.notes }),
  };
}
