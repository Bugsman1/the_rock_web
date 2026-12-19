import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors, SaveResult } from "./api/client";
import { fromDecimal } from "./format";
import type { IsoTimestamp } from "./format";

export type TransactionType = ApiSchema<"TransactionTypeEnum">;

export const transactionTypes = ["income", "expense"] as const satisfies readonly TransactionType[];

export function isTransactionType(value: string): value is TransactionType {
  return transactionTypes.some((type) => type === value);
}

const CATEGORY_NAME_MAX_LENGTH = 100;

export function createCustomCategorySchema(messages: { required: string }) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(CATEGORY_NAME_MAX_LENGTH),
    type: z.enum(transactionTypes),
  });
}

export type CustomCategoryValues = z.infer<ReturnType<typeof createCustomCategorySchema>>;

export type SavedCategory<Category> =
  { ok: true; category: Category } | Extract<SaveResult<keyof CustomCategoryValues>, { ok: false }>;

export function customCategoryToApi(values: CustomCategoryValues) {
  return { name: values.name.trim(), transaction_type: values.type };
}

export function customCategoryErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof CustomCategoryValues> {
  return {
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.transaction_type === undefined ? {} : { type: errors.transaction_type }),
  };
}

export type CashStatus = ApiSchema<"CashTransactionStatusEnum">;

export const cashStatuses: readonly CashStatus[] = ["pending", "approved", "rejected", "cancelled"];

export function isCashStatus(value: unknown): value is CashStatus {
  return cashStatuses.some((status) => status === value);
}

export type CashBox = ApiSchema<"CashBoxEnum">;

export type CashTransaction = {
  id: string;
  project: string;
  projectName: string;
  type: TransactionType;
  category: string;
  categoryLabel: string;
  categoryName: string;
  amount: number;
  at: IsoTimestamp;
  description: string;
  customer: string | undefined;
  customerName: string;
  supplier: string | undefined;
  supplierName: string;
  source: ApiSchema<"SourceEnum">;
  cashBox: CashBox;
  manual: boolean;
  status: CashStatus;
  reviewedAt: IsoTimestamp | undefined;
  reviewedByName: string;
  cancelReason: string;
  byName: string;
};

function optionalId(value: number | null | undefined): string | undefined {
  return value === null || value === undefined ? undefined : String(value);
}

export function categoryShown(transaction: CashTransaction): string {
  return transaction.categoryName === "" ? transaction.categoryLabel : transaction.categoryName;
}

function reviewOf(transaction: ApiSchema<"CashTransaction">) {
  if (transaction.status === "rejected") {
    return { at: transaction.rejected_at, byName: transaction.rejected_by_name };
  }

  if (transaction.status === "cancelled") {
    return { at: transaction.cancelled_at, byName: transaction.cancelled_by_name };
  }

  return { at: transaction.approved_at, byName: transaction.approved_by_name };
}

export function transactionFromApi(transaction: ApiSchema<"CashTransaction">): CashTransaction {
  return {
    id: String(transaction.id),
    project: String(transaction.project),
    projectName: transaction.project_name,
    type: transaction.transaction_type,
    category: transaction.category,
    categoryLabel: transaction.category_display,
    categoryName: transaction.category_name ?? "",
    amount: fromDecimal(transaction.amount),
    at: transaction.transaction_date ?? transaction.created_at,
    description: transaction.description,
    customer: optionalId(transaction.customer),
    customerName: transaction.customer_name,
    supplier: optionalId(transaction.supplier),
    supplierName: transaction.supplier_name,
    source: transaction.source,
    cashBox: transaction.cash_box,
    manual: transaction.source === "manual",
    status: transaction.status,
    reviewedAt: reviewOf(transaction).at ?? undefined,
    reviewedByName: reviewOf(transaction).byName ?? "",
    cancelReason: transaction.cancel_reason,
    byName: transaction.created_by_name ?? "",
  };
}
