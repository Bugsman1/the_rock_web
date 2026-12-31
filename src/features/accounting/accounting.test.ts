import { describe, expect, it } from "vitest";
import { transactionFromApi } from "@/lib/cashTransactions";
import type { CashStatus } from "@/lib/cashTransactions";
import { listedReturns, pendingExpense } from "./accountingTesting";
import {
  approvalSearchFromParams,
  currentMonth,
  drawerParams,
  isRefinersHalfOfPay,
  isReturnEditable,
  listedReturnFromApi,
  netResult,
  periodFromParams,
  periodParams,
  profitAndLossFromApi,
  projectParams,
  projectProfitFromApi,
  summaryFromApi,
} from "./accounting";
import type { ShipmentReturn } from "./accounting";

const now = new Date("2026-11-16T10:00:00Z");

describe("currentMonth", () => {
  it("runs from the first to the last day of this month", () => {
    expect(currentMonth(now)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(currentMonth(new Date("2028-02-10T10:00:00Z"))).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });
});

describe("periodFromParams", () => {
  it("reads a period from the address, else the current month", () => {
    expect(periodFromParams(new URLSearchParams("from=2026-01-01&to=2026-06-30"), now)).toEqual({
      from: "2026-01-01",
      to: "2026-06-30",
    });
    expect(periodFromParams(new URLSearchParams("from=hier&to=2026-06-30"), now)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });
});

describe("periodParams", () => {
  it("writes the period in the address", () => {
    expect(periodParams({ from: "2026-11-01", to: "2026-11-30" }).toString()).toBe(
      "from=2026-11-01&to=2026-11-30",
    );
  });
});

describe("approval search", () => {
  const november = { from: "2026-11-01", to: "2026-11-30" };

  it("reads the trimmed search from the address, empty when none", () => {
    expect(approvalSearchFromParams(new URLSearchParams("q=%20Ahmed%20"))).toBe("Ahmed");
    expect(approvalSearchFromParams(new URLSearchParams())).toBe("");
  });

  it("keeps the search next to the period, and leaves it out when empty", () => {
    expect(projectParams(november, "SHP-12").toString()).toBe(
      "from=2026-11-01&to=2026-11-30&q=SHP-12",
    );
    expect(projectParams(november, "").toString()).toBe("from=2026-11-01&to=2026-11-30");
  });

  it("keeps the search when a drawer opens", () => {
    expect(drawerParams(november, "Ahmed", { kind: "reject", id: "9" }).toString()).toBe(
      "from=2026-11-01&to=2026-11-30&q=Ahmed&reject=9",
    );
  });
});

describe("isRefinersHalfOfPay", () => {
  it("picks only the refiners' cash half of a refiner's pay", () => {
    const pay = {
      ...pendingExpense,
      source: "refining" as const,
      category: "refiners_pay" as const,
    };

    expect(isRefinersHalfOfPay(transactionFromApi({ ...pay, cash_box: "refiners" }))).toBe(true);
    expect(isRefinersHalfOfPay(transactionFromApi({ ...pay, cash_box: "project" }))).toBe(false);
    expect(
      isRefinersHalfOfPay(
        transactionFromApi({
          ...pendingExpense,
          source: "employee_withdrawal",
          cash_box: "refiners",
        }),
      ),
    ).toBe(false);
  });
});

describe("report mapping", () => {
  it("reads the backend's amounts as numbers", () => {
    expect(
      projectProfitFromApi({
        project: 4,
        project_name: "Sfariyat 1",
        income: "0.00",
        expense: "3000.00",
        net_profit: "-3000.00",
        total_returns: "0.00",
        total_losses: "0.00",
        total_profits: "0.00",
      }),
    ).toEqual({ project: "4", income: 0, expense: 3000, netProfit: -3000 });
    expect(
      profitAndLossFromApi({
        income: [{ category: "grinding_income", label: "Broyage", amount: "90000.00" }],
        expenses: [],
        total_income: "90000.00",
        total_expense: "0.00",
        net_profit: "90000.00",
        total_returns: "0.00",
        total_losses: "0.00",
        total_profits: "0.00",
        by_project: [],
      }),
    ).toEqual({
      income: [{ key: "grinding_income", label: "Broyage", amount: 90000 }],
      expenses: [],
      totalIncome: 90000,
      totalExpense: 0,
      netProfit: 90000,
    });
  });

  it("reads the summary's figures and the movements waiting for approval", () => {
    expect(
      summaryFromApi({
        project: 3,
        project_name: "Zouérat 1",
        total_income: "90000.00",
        total_expense: "20000.00",
        net_profit: "70000.00",
        total_returns: "60000.00",
        total_losses: "5000.00",
        total_profits: "0.00",
        receivables: "0.00",
        payables: "0.00",
        supplier_advances: "0.00",
        capital: "0.00",
        cash_balance: "0.00",
        unapproved_transactions: 2,
      }),
    ).toEqual({
      income: 90000,
      expense: 20000,
      netProfit: 70000,
      returns: 60000,
      losses: 5000,
      profits: 0,
      unapproved: 2,
    });
  });
});

describe("isReturnEditable", () => {
  const entry = (cashStatus?: CashStatus, profitCashStatus?: CashStatus): ShipmentReturn => ({
    settlement: "4",
    settlementNumber: "STL-2026-00004",
    customerName: "Ahmed",
    customerPhone: "+222 22 41 18 30",
    shipment: "60",
    shipmentNumber: "SHP-00060",
    totalCost: 30000,
    goldWithoutMercury: 12.5,
    returnAmount: cashStatus === undefined ? undefined : 36000,
    loss: undefined,
    profit: undefined,
    cashStatus,
    profitCashStatus,
  });

  it("lets a return change until one of its incomes is rejected or cancelled", () => {
    expect(isReturnEditable(entry())).toBe(true);
    expect(isReturnEditable(entry("pending", "pending"))).toBe(true);
    expect(isReturnEditable(entry("approved", "approved"))).toBe(true);
    expect(isReturnEditable(entry("rejected"))).toBe(false);
    expect(isReturnEditable(entry("approved", "cancelled"))).toBe(false);
  });
});

describe("netResult", () => {
  it("names a negative net a loss, shown without its minus", () => {
    expect(netResult(70000)).toEqual({ label: "netProfit", amount: 70000 });
    expect(netResult(0)).toEqual({ label: "netProfit", amount: 0 });
    expect(netResult(-3000)).toEqual({ label: "netLoss", amount: 3000 });
  });
});

describe("listedReturnFromApi", () => {
  it("reads a listed return with its settlement and client", () => {
    const [notEntered, approved] = listedReturns;

    expect(notEntered === undefined ? undefined : listedReturnFromApi(notEntered)).toEqual({
      settlement: "4",
      settlementNumber: "STL-2026-00004",
      customerName: "Ahmed",
      customerPhone: "+222 22 41 18 30",
      shipment: "52",
      shipmentNumber: "SHP-00052",
      totalCost: 30000,
      goldWithoutMercury: 12.5,
      returnAmount: undefined,
      loss: undefined,
      profit: undefined,
      cashStatus: undefined,
      profitCashStatus: undefined,
    });
    expect(approved === undefined ? undefined : listedReturnFromApi(approved)).toMatchObject({
      returnAmount: 30000,
      loss: 0,
      cashStatus: "approved",
    });
  });
});
