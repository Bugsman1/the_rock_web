import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { FilterFields } from "@/lib/filters";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";

export type DebtStatus = ApiSchema<"DebtStatusEnum">;

export type DebtHistoryEntry = {
  key: string;
  type: ApiSchema<"DebtHistoryEntryTypeEnum">;
  date: IsoTimestamp;
  amount: number;
  text: string;
  createdBy: string;
  balance: number;
};

export type DebtBalance = {
  project: string;
  projectName: string;
  total: number;
  paid: number;
  remaining: number;
  status: DebtStatus;
};

const DEBT_TEXT_MAX_LENGTH = 200;

const NOTES_MAX_LENGTH = 1000;

export const debtStatuses: readonly DebtStatus[] = ["open", "partially_paid", "paid"];

export const debtFilterFields: FilterFields<DebtBalance> = {
  groups: [
    {
      key: "status",
      options: debtStatuses.map((status) => ({
        value: status,
        matches: (balance) => balance.status === status,
      })),
    },
  ],
};

export function debtBalancesFromApi(
  balances: readonly ApiSchema<"DebtBalance">[],
): readonly DebtBalance[] {
  return balances.flatMap(({ project, project_name, ...balance }) =>
    project === null
      ? []
      : [
          {
            project: String(project),
            projectName: project_name ?? "",
            total: fromDecimal(balance.total_amount),
            paid: fromDecimal(balance.paid_amount),
            remaining: fromDecimal(balance.remaining_amount),
            status: balance.status,
          },
        ],
  );
}

export function debtHistoryFromApi(entry: ApiSchema<"DebtHistoryEntry">): DebtHistoryEntry {
  return {
    key: `${entry.type}-${String(entry.id)}`,
    type: entry.type,
    date: entry.date,
    amount: fromDecimal(entry.amount),
    text: entry.text,
    createdBy: entry.created_by_name ?? "",
    balance: fromDecimal(entry.balance),
  };
}

export type DebtAction = "add" | "decrease" | "payOff";

const everyAction: readonly DebtAction[] = ["add", "decrease", "payOff"];

export function isDebtAction(value: string | null): value is DebtAction {
  return everyAction.some((action) => action === value);
}

export function debtActions(balance: DebtBalance): readonly DebtAction[] {
  return balance.status === "paid" ? ["add"] : everyAction;
}

function amountSchema(amountInvalid: string) {
  return z.number({ error: amountInvalid }).positive(amountInvalid);
}

export function createNewDebtSchema(messages: { required: string; amountInvalid: string }) {
  return z.object({
    project: z.string().min(1, messages.required),
    description: z.string().trim().min(1, messages.required).max(DEBT_TEXT_MAX_LENGTH),
    amount: amountSchema(messages.amountInvalid),
  });
}

export type NewDebtValues = z.infer<ReturnType<typeof createNewDebtSchema>>;

export function createPaymentSchema(
  messages: { amountInvalid: string; amountTooHigh: string },
  remaining: number,
) {
  return z.object({
    amount: amountSchema(messages.amountInvalid).max(remaining, messages.amountTooHigh),
    notes: z.string().max(NOTES_MAX_LENGTH),
  });
}

export type PaymentValues = z.infer<ReturnType<typeof createPaymentSchema>>;

export function newDebtToApi(customerId: string, values: NewDebtValues) {
  return {
    customer: Number(customerId),
    project: Number(values.project),
    description: values.description.trim(),
    original_amount: toMoneyDecimal(values.amount),
  };
}

export function paymentToApi(customerId: string, project: string, values: PaymentValues) {
  return {
    customer: Number(customerId),
    project: Number(project),
    amount: toMoneyDecimal(values.amount),
    notes: values.notes.trim(),
  };
}

export function newDebtErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof NewDebtValues> {
  return {
    ...(errors.project === undefined ? {} : { project: errors.project }),
    ...(errors.description === undefined ? {} : { description: errors.description }),
    ...(errors.original_amount === undefined ? {} : { amount: errors.original_amount }),
  };
}

export function paymentErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof PaymentValues> {
  const amount = errors.amount ?? errors.customer ?? errors.project;

  return {
    ...(amount === undefined ? {} : { amount }),
    ...(errors.notes === undefined ? {} : { notes: errors.notes }),
  };
}

export type CustomerLoss = {
  key: string;
  settlementNumber: string;
  shipmentNumber: string;
  projectName: string;
  date: string;
  totalCost: number;
  returnAmount: number;
  loss: number;
};

export type CustomerLosses = {
  losses: readonly CustomerLoss[];
  totalCost: number;
  totalReturn: number;
  totalLoss: number;
};

export function lossesFromApi(report: ApiSchema<"CustomerLosses">): CustomerLosses {
  return {
    losses: report.losses.map((row) => ({
      key: `${String(row.settlement)}-${String(row.shipment)}`,
      settlementNumber: row.settlement_number,
      shipmentNumber: row.shipment_number,
      projectName: row.project_name,
      date: row.date,
      totalCost: fromDecimal(row.total_cost),
      returnAmount: fromDecimal(row.return_amount),
      loss: fromDecimal(row.loss),
    })),
    totalCost: fromDecimal(report.total_cost),
    totalReturn: fromDecimal(report.total_return),
    totalLoss: fromDecimal(report.total_loss),
  };
}
