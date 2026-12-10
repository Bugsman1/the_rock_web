import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { CashStatus, TransactionType } from "@/lib/cashTransactions";
import { nowAsTimeValue, requiredIsoDate, requiredTime, todayAsInputValue } from "@/lib/datetime";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";

const DESCRIPTION_MAX_LENGTH = 255;

export type DailyBalance = {
  project: ProjectId;
  projectName: string;
  balance: number;
  pendingExpense: number;
  available: number;
};

export type DailyMovement = {
  id: string;
  project: ProjectId;
  type: TransactionType;
  at: IsoTimestamp;
  description: string;
  amount: number;
  status: CashStatus;
  byName: string;
  handWritten: boolean;
};

export function dailyBalanceFromApi(balance: ApiSchema<"DailyCashBalance">): DailyBalance {
  return {
    project: String(balance.project),
    projectName: balance.project_name,
    balance: fromDecimal(balance.balance),
    pendingExpense: fromDecimal(balance.pending_expense),
    available: fromDecimal(balance.available),
  };
}

export function dailyMovementFromApi(movement: ApiSchema<"DailyExpense">): DailyMovement {
  return {
    id: String(movement.id),
    project: String(movement.project),
    type: movement.transaction_type,
    at: movement.transaction_date ?? movement.created_at,
    description: movement.description,
    amount: fromDecimal(movement.amount),
    status: movement.status,
    byName: movement.created_by_name ?? "",
    handWritten: movement.category === "daily_expenses",
  };
}

export function isSpendEditable(movement: DailyMovement): boolean {
  return movement.handWritten && (movement.status === "pending" || movement.status === "approved");
}

export function createSpendSchema(messages: {
  required: string;
  dateInvalid: string;
  timeInvalid: string;
  amountInvalid: string;
}) {
  return z.object({
    amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
    date: requiredIsoDate(messages),
    time: requiredTime(messages),
    description: z.string().trim().min(1, messages.required).max(DESCRIPTION_MAX_LENGTH),
  });
}

export type SpendValues = z.infer<ReturnType<typeof createSpendSchema>>;

const spendFields: readonly (keyof SpendValues)[] = ["amount", "date", "time", "description"];

export function isSpendField(value: string): value is keyof SpendValues {
  return spendFields.some((field) => field === value);
}

export function spendFormValues(movement: DailyMovement | undefined, now: Date): SpendValues {
  const moment = movement === undefined ? now : new Date(movement.at);

  return {
    amount: movement?.amount ?? Number.NaN,
    date: todayAsInputValue(moment),
    time: nowAsTimeValue(moment),
    description: movement?.description ?? "",
  };
}

export function spendToApi(project: ProjectId, values: SpendValues, at: IsoTimestamp) {
  return {
    project: Number(project),
    amount: toMoneyDecimal(values.amount),
    transaction_date: at,
    description: values.description.trim(),
  };
}

export function spendErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof SpendValues> {
  return {
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...(errors.transaction_date === undefined ? {} : { date: errors.transaction_date }),
    ...(errors.description === undefined ? {} : { description: errors.description }),
  };
}
