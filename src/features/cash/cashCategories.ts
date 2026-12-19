import type { ApiSchema } from "@/lib/api/client";
import type { TransactionType } from "@/lib/cashTransactions";
import type { CashCategory } from "./cash";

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
