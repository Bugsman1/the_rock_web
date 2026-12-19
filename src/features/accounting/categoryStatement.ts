import type { ApiSchema } from "@/lib/api/client";
import { isTransactionType } from "@/lib/cashTransactions";
import type { TransactionType } from "@/lib/cashTransactions";
import { fromDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { periodParams } from "./accounting";
import type { Period } from "./accounting";

const CATEGORY_VALUE = /^([a-z_]+|\d+)$/;

export type CategoryStatementLine = {
  id: string;
  at: IsoTimestamp;
  type: TransactionType;
  categoryName: string;
  description: string;
  partyName: string;
  amount: number;
  balance: number;
};

export type CategoryStatement = {
  label: string;
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  lines: readonly CategoryStatementLine[];
};

export function categoryFromParams(params: URLSearchParams): string | undefined {
  const category = params.get("category") ?? "";

  return CATEGORY_VALUE.test(category) ? category : undefined;
}

export function categoryStatementParams(category: string, period: Period): URLSearchParams {
  const params = periodParams(period);
  params.set("category", category);

  return params;
}

export function categoryStatementFromApi(
  statement: ApiSchema<"CategoryStatement">,
): CategoryStatement {
  return {
    label: statement.label,
    openingBalance: fromDecimal(statement.opening_balance),
    income: fromDecimal(statement.total_income),
    expense: fromDecimal(statement.total_expense),
    closingBalance: fromDecimal(statement.closing_balance),
    lines: statement.transactions.flatMap((line) =>
      isTransactionType(line.transaction_type)
        ? [
            {
              id: String(line.id),
              at: line.transaction_date,
              type: line.transaction_type,
              categoryName: line.category_name === "" ? line.category_display : line.category_name,
              description: line.description,
              partyName: line.party_name,
              amount: fromDecimal(line.amount),
              balance: fromDecimal(line.balance),
            },
          ]
        : [],
    ),
  };
}
