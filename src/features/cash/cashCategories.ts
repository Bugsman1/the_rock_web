import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { TransactionType } from "@/lib/cashTransactions";
import { transactionTypes } from "./cash";
import type { CashCategory } from "./cash";

const CATEGORY_NAME_MAX_LENGTH = 100;

export type CustomCategory = {
  id: string;
  name: string;
  type: TransactionType;
};

export function customCategoryFromApi(category: ApiSchema<"CustomCashCategory">): CustomCategory {
  return {
    id: String(category.id),
    name: category.name,
    type: category.transaction_type,
  };
}

export function asCashCategory(category: CustomCategory): CashCategory {
  return {
    value: category.id,
    label: category.name,
    type: category.type,
    automatic: false,
    custom: true,
  };
}

export function createCustomCategorySchema(messages: { required: string }) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(CATEGORY_NAME_MAX_LENGTH),
    type: z.enum(transactionTypes),
  });
}

export type CustomCategoryValues = z.infer<ReturnType<typeof createCustomCategorySchema>>;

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
