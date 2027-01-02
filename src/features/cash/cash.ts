import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { requiredIsoDate, requiredTime } from "@/lib/datetime";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { CashBox, CashTransaction, TransactionType } from "@/lib/cashTransactions";

const DESCRIPTION_MAX_LENGTH = 255;
const CANCEL_REASON_MAX_LENGTH = 255;
const CATEGORY_NAME_MAX_LENGTH = 100;

export const cashBoxes = [
  "project",
  "refiners",
  "daily",
  "east_park",
  "west_park",
] as const satisfies readonly CashBox[];

export function isCashBox(value: string): value is CashBox {
  return cashBoxes.some((box) => box === value);
}

export type CashCategory = {
  value: string;
  label: string;
  type: TransactionType;
  automatic: boolean;
  custom: boolean;
};

export type ProjectBalance = {
  project: string;
  projectName: string;
  capital: number;
  income: number;
  expense: number;
  ownerBalance: number;
  refinersBalance: number;
  dailyBalance: number;
  eastParkBalance: number;
  westParkBalance: number;
};

export function isEditable(transaction: CashTransaction): boolean {
  return transaction.manual && transaction.cashBox !== "daily" && transaction.status === "pending";
}

export function isCancellable(transaction: CashTransaction): boolean {
  return (
    transaction.manual && (transaction.status === "pending" || transaction.status === "approved")
  );
}

export function createCancelSchema() {
  return z.object({ reason: z.string().trim().max(CANCEL_REASON_MAX_LENGTH) });
}

export type CancelValues = z.infer<ReturnType<typeof createCancelSchema>>;

export function cancelErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof CancelValues> {
  return errors.reason === undefined ? {} : { reason: errors.reason };
}

export function categoryFromApi(category: ApiSchema<"CashCategory">): CashCategory {
  return {
    value: category.value,
    label: category.label,
    type: category.transaction_type,
    automatic: category.is_automatic,
    custom: category.is_custom,
  };
}

export const OTHER_EXPENSE = "other_expense";

type TransactionQuery = NonNullable<
  paths["/api/v1/cash-transactions/"]["get"]["parameters"]["query"]
>;

export type FilterCategory = NonNullable<TransactionQuery["category__in"]>[number];

const filterCategories = [
  "grinding_income",
  "refining_income",
  "transport_income",
  "equipment_rental",
  "other_services",
  "customer_debt_payment",
  "settlement_return",
  "settlement_profit",
  "refiners_earnings",
  "transport_refund",
  "shipment_debt_return",
  "other_income",
  "grinding_expense",
  "refining_expense",
  "transport_expense",
  "materials",
  "wages",
  "fuel",
  "maintenance",
  "spare_parts",
  "electricity",
  "supplier_payment",
  "employee_withdrawal",
  "refiners_pay",
  "shipment_debt",
  "daily_cash_funding",
  "daily_expenses",
  "mine_expense",
  "vehicle_expense",
  "water",
  "machinery_equipment",
  "small_vehicles",
  "trucks",
  "other_expense",
  "unloading",
  "unloading_earnings",
  "park_transfer",
  "park_transfer_earnings",
] as const satisfies readonly FilterCategory[];

export function isFilterCategory(value: string): value is FilterCategory {
  return filterCategories.some((category) => category === value);
}

/** Shown only for a project with unloading parks. */
export const parkCategories: readonly string[] = [
  "unloading",
  "unloading_earnings",
  "park_transfer",
  "park_transfer_earnings",
];

export function isParkBox(box: CashBox): boolean {
  return box === "east_park" || box === "west_park";
}

const builtinExpenses: readonly string[] = [
  "fuel",
  "daily_expenses",
  "maintenance",
  "materials",
  "transport_expense",
  "electricity",
  "water",
  "machinery_equipment",
  "small_vehicles",
  "trucks",
];

export function formCategories(
  categories: readonly CashCategory[],
  type: TransactionType,
): readonly CashCategory[] {
  const manual = categories.filter((category) => category.type === type && !category.automatic);
  const picked = (values: readonly string[]) =>
    values.flatMap((value) => manual.find((category) => category.value === value) ?? []);

  return type === "income"
    ? manual
    : [
        ...picked(builtinExpenses),
        ...manual.filter((category) => category.custom),
        ...picked([OTHER_EXPENSE]),
      ];
}

export function balanceFromApi(balance: ApiSchema<"ProjectCashBalance">): ProjectBalance {
  return {
    project: String(balance.project),
    projectName: balance.project_name,
    capital: fromDecimal(balance.capital),
    income: fromDecimal(balance.income),
    expense: fromDecimal(balance.expense),
    ownerBalance: fromDecimal(balance.owner_balance),
    refinersBalance: fromDecimal(balance.refiners_balance),
    dailyBalance: fromDecimal(balance.daily_balance),
    eastParkBalance: fromDecimal(balance.east_park_balance),
    westParkBalance: fromDecimal(balance.west_park_balance),
  };
}

type TransactionMessages = {
  required: string;
  dateInvalid: string;
  timeInvalid: string;
  amountInvalid: string;
};

export function createTransactionSchema(messages: TransactionMessages) {
  return z
    .object({
      category: z.string().min(1, messages.required),
      categoryName: z.string().trim().max(CATEGORY_NAME_MAX_LENGTH),
      amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
      date: requiredIsoDate(messages),
      time: requiredTime(messages),
      description: z.string().trim().min(1, messages.required).max(DESCRIPTION_MAX_LENGTH),
      customer: z.string(),
      supplier: z.string(),
    })
    .superRefine((values, context) => {
      if (values.category === OTHER_EXPENSE && values.categoryName === "") {
        context.addIssue({ code: "custom", path: ["categoryName"], message: messages.required });
      }
    });
}

export type TransactionValues = z.infer<ReturnType<typeof createTransactionSchema>>;

const transactionFields: readonly (keyof TransactionValues)[] = [
  "category",
  "categoryName",
  "amount",
  "date",
  "time",
  "description",
  "customer",
  "supplier",
];

export function isTransactionField(value: string): value is keyof TransactionValues {
  return transactionFields.some((field) => field === value);
}

export function transactionToApi(
  project: string,
  type: TransactionType,
  values: TransactionValues,
  at: IsoTimestamp,
) {
  return {
    project: Number(project),
    transaction_type: type,
    category: values.category,
    category_name: values.category === OTHER_EXPENSE ? values.categoryName.trim() : "",
    amount: toMoneyDecimal(values.amount),
    transaction_date: at,
    description: values.description.trim(),
    customer: values.customer === "" ? null : Number(values.customer),
    supplier: values.supplier === "" ? null : Number(values.supplier),
  };
}

export function transactionErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof TransactionValues> {
  return {
    ...(errors.category === undefined ? {} : { category: errors.category }),
    ...(errors.category_name === undefined ? {} : { categoryName: errors.category_name }),
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...(errors.transaction_date === undefined ? {} : { date: errors.transaction_date }),
    ...(errors.description === undefined ? {} : { description: errors.description }),
    ...(errors.customer === undefined ? {} : { customer: errors.customer }),
    ...(errors.supplier === undefined ? {} : { supplier: errors.supplier }),
  };
}
