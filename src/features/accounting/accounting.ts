import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { CashStatus, CashTransaction } from "@/lib/cashTransactions";
import { isIsoDate, todayAsInputValue } from "@/lib/datetime";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { isRecordId } from "@/lib/projects";

export type Period = { from: string; to: string };

export type ProjectProfit = {
  project: string;
  income: number;
  expense: number;
  netProfit: number;
};

export type AccountAmount = { key: string; label: string; amount: number };

export type ProfitAndLoss = {
  income: readonly AccountAmount[];
  expenses: readonly AccountAmount[];
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
};

export type AccountingSummary = {
  income: number;
  expense: number;
  netProfit: number;
  returns: number;
  profits: number;
  losses: number;
  unapproved: number;
};

export type NetResult = { label: "netProfit" | "netLoss"; amount: number };

export function netResult(netProfit: number): NetResult {
  return netProfit < 0
    ? { label: "netLoss", amount: -netProfit }
    : { label: "netProfit", amount: netProfit };
}

export type PartyAmount = { id: string; name: string; amount: number };

export type Receivables = { customers: readonly PartyAmount[]; total: number };

export type Payables = {
  suppliers: readonly PartyAmount[];
  total: number;
  advances: readonly PartyAmount[];
  advancesTotal: number;
};

export type ReturnsFilter = "all" | "waiting" | "costsNotReturned";

export type ShipmentReturn = {
  settlement: string;
  settlementNumber: string;
  customerName: string;
  customerPhone: string;
  shipment: string;
  shipmentNumber: string;
  totalCost: number;
  goldWithoutMercury: number;
  returnAmount: number | undefined;
  loss: number | undefined;
  profit: number | undefined;
  cashStatus: CashStatus | undefined;
  profitCashStatus: CashStatus | undefined;
};

export type AccountingDrawer =
  { kind: "reject"; id: string } | { kind: "return"; settlement: string; shipment: string };

export function currentMonth(now: Date): Period {
  const today = todayAsInputValue(now);
  const [year = "", month = ""] = today.split("-");
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();

  return {
    from: `${year}-${month}-01`,
    to: `${year}-${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function periodFromParams(params: URLSearchParams, now: Date): Period {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  return isIsoDate(from) && isIsoDate(to) ? { from, to } : currentMonth(now);
}

export function periodParams(period: Period): URLSearchParams {
  return new URLSearchParams({ from: period.from, to: period.to });
}

export function projectProfitFromApi(row: ApiSchema<"ProjectProfit">): ProjectProfit {
  return {
    project: String(row.project),
    income: fromDecimal(row.income),
    expense: fromDecimal(row.expense),
    netProfit: fromDecimal(row.net_profit),
  };
}

function amountFromApi(row: ApiSchema<"CategoryAmount">): AccountAmount {
  return { key: row.category, label: row.label, amount: fromDecimal(row.amount) };
}

export function profitAndLossFromApi(report: ApiSchema<"ProfitAndLoss">): ProfitAndLoss {
  return {
    income: report.income.map(amountFromApi),
    expenses: report.expenses.map(amountFromApi),
    totalIncome: fromDecimal(report.total_income),
    totalExpense: fromDecimal(report.total_expense),
    netProfit: fromDecimal(report.net_profit),
  };
}

export function isRefinersHalfOfPay(transaction: CashTransaction): boolean {
  return transaction.source === "refining" && transaction.cashBox === "refiners";
}

/** The park's income of an unloading or a transfer: its daily cash half is the one reviewed. */
export function isParkHalfOfCost(transaction: CashTransaction): boolean {
  return (
    (transaction.source === "unloading" ||
      transaction.source === "arrival_unloading" ||
      transaction.source === "park_transfer") &&
    (transaction.cashBox === "east_park" || transaction.cashBox === "west_park")
  );
}

export function summaryFromApi(summary: ApiSchema<"FinancialSummary">): AccountingSummary {
  return {
    income: fromDecimal(summary.total_income),
    expense: fromDecimal(summary.total_expense),
    netProfit: fromDecimal(summary.net_profit),
    returns: fromDecimal(summary.total_returns),
    losses: fromDecimal(summary.total_losses),
    profits: fromDecimal(summary.total_profits),
    unapproved: summary.unapproved_transactions,
  };
}

export function receivablesFromApi(report: ApiSchema<"Receivables">): Receivables {
  return {
    customers: report.customers.map((row) => ({
      id: String(row.customer),
      name: row.customer_name,
      amount: fromDecimal(row.total),
    })),
    total: fromDecimal(report.total),
  };
}

function supplierAmountOf(row: ApiSchema<"SupplierAmount">): PartyAmount {
  return { id: String(row.supplier), name: row.supplier_name, amount: fromDecimal(row.amount) };
}

export function payablesFromApi(report: ApiSchema<"Payables">): Payables {
  return {
    suppliers: report.suppliers.map(supplierAmountOf),
    total: fromDecimal(report.total),
    advances: report.advances.map(supplierAmountOf),
    advancesTotal: fromDecimal(report.advances_total),
  };
}

function optionalAmount(value: string | null): number | undefined {
  return value === null ? undefined : fromDecimal(value);
}

type ReturnSettlement = { id: number; number: string; customerName: string; customerPhone: string };

function shipmentReturnOf(
  row: ApiSchema<"SettlementReturnRow">,
  settlement: ReturnSettlement,
): ShipmentReturn {
  return {
    settlement: String(settlement.id),
    settlementNumber: settlement.number,
    customerName: settlement.customerName,
    customerPhone: formatPhone(settlement.customerPhone),
    shipment: String(row.shipment),
    shipmentNumber: row.shipment_number,
    totalCost: fromDecimal(row.total_cost),
    goldWithoutMercury: fromDecimal(row.gold_weight_without_mercury),
    returnAmount: optionalAmount(row.return_amount),
    loss: optionalAmount(row.loss),
    profit: optionalAmount(row.profit),
    cashStatus: row.cash_status ?? undefined,
    profitCashStatus: row.profit_cash_status ?? undefined,
  };
}

export function shipmentReturnsFromApi(settlement: ApiSchema<"Settlement">): ShipmentReturn[] {
  return settlement.returns.map((row) =>
    shipmentReturnOf(row, {
      id: settlement.id,
      number: settlement.number,
      customerName: settlement.customer_name,
      customerPhone: settlement.customer_phone,
    }),
  );
}

export function listedReturnFromApi(row: ApiSchema<"SettlementReturnList">): ShipmentReturn {
  return shipmentReturnOf(row, {
    id: row.settlement,
    number: row.settlement_number,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
  });
}

const lockedStatuses: readonly CashStatus[] = ["rejected", "cancelled"];

export function isReturnEditable(entry: ShipmentReturn): boolean {
  return [entry.cashStatus, entry.profitCashStatus].every(
    (status) => status === undefined || !lockedStatuses.includes(status),
  );
}

export function drawerFromParams(params: URLSearchParams): AccountingDrawer | undefined {
  const reject = params.get("reject") ?? "";
  const [settlement = "", shipment = ""] = (params.get("return") ?? "").split(":");

  if (isRecordId(reject)) return { kind: "reject", id: reject };
  if (isRecordId(settlement) && isRecordId(shipment)) {
    return { kind: "return", settlement, shipment };
  }

  return undefined;
}

export function approvalSearchFromParams(params: URLSearchParams): string {
  return (params.get("q") ?? "").trim();
}

export function projectParams(period: Period, search: string): URLSearchParams {
  const params = periodParams(period);

  if (search !== "") params.set("q", search);

  return params;
}

export function drawerParams(
  period: Period,
  search: string,
  drawer: AccountingDrawer,
): URLSearchParams {
  const params = projectParams(period, search);

  if (drawer.kind === "reject") params.set("reject", drawer.id);
  else params.set("return", `${drawer.settlement}:${drawer.shipment}`);

  return params;
}

export function createReturnSchema(messages: { returnInvalid: string }) {
  return z.object({
    returnAmount: z.number({ error: messages.returnInvalid }).min(0, messages.returnInvalid),
  });
}

export type ReturnValues = z.infer<ReturnType<typeof createReturnSchema>>;

export function returnToApi(values: ReturnValues) {
  return { return_amount: toMoneyDecimal(values.returnAmount) };
}

export function returnErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof ReturnValues> {
  return errors.return_amount === undefined ? {} : { returnAmount: errors.return_amount };
}
