import type { ApiSchema } from "@/lib/api/client";
import { fromDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";

export type StatementLine = {
  key: string;
  type: ApiSchema<"CustomerStatementLineTypeEnum">;
  at: IsoTimestamp;
  amount: number;
  description: string;
  byName: string;
  balance: number;
};

export type StatementSettlement = {
  id: string;
  number: string;
  at: IsoTimestamp;
  shipmentNumber: string | undefined;
  transport: number;
  unloading: number;
  grinding: number;
  refining: number;
  debts: number;
  totalDue: number;
  returnAmount: number | undefined;
  result: number | undefined;
};

export type CustomerStatement = {
  openingBalance: number;
  debts: number;
  paid: number;
  closingBalance: number;
  status: ApiSchema<"CustomerBalanceStatusEnum">;
  lines: readonly StatementLine[];
  settlements: readonly StatementSettlement[];
  settlementsDue: number;
};

function optionalAmount(value: string | null): number | undefined {
  return value === null ? undefined : fromDecimal(value);
}

function resultOf(row: ApiSchema<"CustomerStatementSettlement">): number | undefined {
  if (row.profit !== null) return fromDecimal(row.profit);
  if (row.loss !== null) return -fromDecimal(row.loss);

  return undefined;
}

function settlementFromApi(row: ApiSchema<"CustomerStatementSettlement">): StatementSettlement {
  return {
    id: String(row.id),
    number: row.number,
    at: row.date,
    shipmentNumber: row.shipment_number ?? undefined,
    transport: fromDecimal(row.transport),
    unloading: fromDecimal(row.unloading),
    grinding: fromDecimal(row.grinding),
    refining: fromDecimal(row.refining),
    debts: fromDecimal(row.debts),
    totalDue: fromDecimal(row.total_due),
    returnAmount: optionalAmount(row.return_amount),
    result: resultOf(row),
  };
}

export function customerStatementFromApi(
  statement: ApiSchema<"CustomerStatement">,
): CustomerStatement {
  return {
    openingBalance: fromDecimal(statement.opening_balance),
    debts: fromDecimal(statement.total_debts),
    paid: fromDecimal(statement.total_paid),
    closingBalance: fromDecimal(statement.closing_balance),
    status: statement.balance_status,
    lines: statement.transactions.map((line) => ({
      key: `${line.type}-${String(line.id)}`,
      type: line.type,
      at: line.date,
      amount: fromDecimal(line.amount),
      description: line.description,
      byName: line.created_by_name ?? "",
      balance: fromDecimal(line.balance),
    })),
    settlements: statement.settlements.map(settlementFromApi),
    settlementsDue: fromDecimal(statement.settlements_total.total_due),
  };
}
