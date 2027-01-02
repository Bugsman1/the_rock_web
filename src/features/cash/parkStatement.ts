import type { ApiSchema } from "@/lib/api/client";
import { isIsoDate } from "@/lib/datetime";
import { fromDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { isPark } from "@/lib/parks";
import type { Park } from "@/lib/parks";
import type { TransactionType } from "@/lib/cashTransactions";

export type ParkStatementLine = {
  id: string;
  at: IsoTimestamp;
  type: TransactionType;
  categoryName: string;
  description: string;
  customerName: string;
  amount: number;
};

export type ParkStatement = {
  /** What the park holds, at the end of the period when one ends. */
  balance: number;
  lines: readonly ParkStatementLine[];
};

/** Both dates are optional; "" leaves that side open. */
export type ParkStatementQuery = { park: Park; from: string; to: string };

export function parkStatementQueryFromParams(params: URLSearchParams): ParkStatementQuery {
  const park = params.get("park") ?? "";
  const date = (name: string) => {
    const value = params.get(name) ?? "";

    return isIsoDate(value) ? value : "";
  };
  const from = date("from");
  const to = date("to");

  return {
    park: isPark(park) ? park : "east",
    from,
    // An end before the start is refused by the backend.
    to: from !== "" && to !== "" && to < from ? "" : to,
  };
}

export function parkStatementParams({ park, from, to }: ParkStatementQuery): URLSearchParams {
  return new URLSearchParams({
    park,
    ...(from === "" ? {} : { from }),
    ...(to === "" ? {} : { to }),
  });
}

export function parkStatementFromApi(statement: ApiSchema<"ParkStatement">): ParkStatement {
  return {
    balance: fromDecimal(statement.balance),
    lines: statement.transactions.map((line) => ({
      id: String(line.id),
      at: line.transaction_date,
      type: line.transaction_type,
      categoryName: line.category_name,
      description: line.description,
      customerName: line.customer_name ?? "",
      amount: fromDecimal(line.amount),
    })),
  };
}
