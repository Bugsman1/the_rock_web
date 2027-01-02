import { describe, expect, it } from "vitest";
import {
  balanceFromApi,
  createTransactionSchema,
  isEditable,
  transactionErrorsFromApi,
  transactionToApi,
} from "./cash";
import { transactionFromApi } from "@/lib/cashTransactions";
import type { TransactionValues } from "./cash";
import { apiTransaction, automaticTransaction } from "./cashTesting";

const at = "2026-11-12T09:30:00.000Z";

const values: TransactionValues = {
  category: "fuel",
  categoryName: "",
  amount: 1500.5,
  date: "2026-11-12",
  time: "09:30",
  description: "  Gasoil  ",
  customer: "",
  supplier: "5",
};

describe("transactionFromApi", () => {
  it("reads the movement with its project, category label and references", () => {
    expect(
      transactionFromApi({
        ...apiTransaction,
        transaction_type: "expense",
        category: "fuel",
        source: "manual",
      }),
    ).toEqual({
      id: "9",
      project: "3",
      projectName: "Zouérat 1",
      type: "expense",
      category: "fuel",
      categoryLabel: "Carburant",
      categoryName: "",
      amount: 15000,
      at: "2026-11-12T09:30:00Z",
      description: "Gasoil groupe",
      customer: undefined,
      customerName: "",
      supplier: "5",
      supplierName: "Sidi Fournitures",
      source: "manual",
      cashBox: "project",
      manual: true,
      status: "pending",
      reviewedAt: undefined,
      reviewedByName: "",
      cancelReason: "",
      byName: "Aicha",
    });
  });
});

describe("transactionFromApi review", () => {
  it("names who rejected a rejected movement, and when", () => {
    expect(
      transactionFromApi({
        ...apiTransaction,
        status: "rejected",
        rejected_at: "2026-11-13T10:00:00Z",
        rejected_by_name: "Mariem",
      }),
    ).toMatchObject({
      status: "rejected",
      reviewedAt: "2026-11-13T10:00:00Z",
      reviewedByName: "Mariem",
    });
  });
});

describe("isEditable", () => {
  const manual = transactionFromApi({
    ...apiTransaction,
    transaction_type: "expense",
    category: "fuel",
    source: "manual",
  });

  it("lets only a manual movement still waiting for approval be changed", () => {
    expect(isEditable(manual)).toBe(true);
    expect(isEditable({ ...manual, status: "approved" })).toBe(false);
    expect(isEditable({ ...manual, status: "rejected" })).toBe(false);
    expect(isEditable({ ...manual, cashBox: "daily" })).toBe(false);
    expect(
      isEditable(
        transactionFromApi({
          ...automaticTransaction,
          transaction_type: "income",
          category: "customer_debt_payment",
          source: "debt_payment",
        }),
      ),
    ).toBe(false);
  });
});

describe("balanceFromApi", () => {
  it("reads the project's own cash apart from its refiners' and daily cash", () => {
    expect(
      balanceFromApi({
        project: 4,
        project_name: "Sfariyat 1",
        capital: "0.00",
        income: "0.00",
        expense: "2000.00",
        net: "-2000.00",
        owner_balance: "-2000.00",
        refiners_income: "500.00",
        refiners_expense: "0.00",
        refiners_balance: "500.00",
        east_park_balance: "0.00",
        west_park_balance: "0.00",
        daily_income: "300.00",
        daily_expense: "100.00",
        daily_balance: "200.00",
        balance: "-1300.00",
      }),
    ).toEqual({
      project: "4",
      projectName: "Sfariyat 1",
      capital: 0,
      income: 0,
      expense: 2000,
      ownerBalance: -2000,
      refinersBalance: 500,
      dailyBalance: 200,
      eastParkBalance: 0,
      westParkBalance: 0,
    });
  });
});

describe("createTransactionSchema", () => {
  const schema = createTransactionSchema({
    required: "required",
    dateInvalid: "date",
    timeInvalid: "time",
    amountInvalid: "amount",
  });

  it("accepts a movement with its category, amount, moment and description", () => {
    expect(schema.safeParse(values).success).toBe(true);
  });

  it("requires every field but the references", () => {
    const issues =
      schema
        .safeParse({ ...values, category: "", amount: 0, description: " " })
        .error?.issues.map((issue) => [issue.path.join("."), issue.message]) ?? [];

    expect(Object.fromEntries(issues)).toEqual({
      category: "required",
      amount: "amount",
      description: "required",
    });
  });
});

describe("transactionToApi", () => {
  it("sends the amount as typed, the moment, the trimmed description and empty references as null", () => {
    expect(transactionToApi("3", "expense", values, at)).toEqual({
      project: 3,
      transaction_type: "expense",
      category: "fuel",
      category_name: "",
      amount: "1500.5",
      transaction_date: at,
      description: "Gasoil",
      customer: null,
      supplier: 5,
    });
  });

  it("sends the trimmed name of another expense, and no name for any other category", () => {
    expect(
      transactionToApi(
        "3",
        "expense",
        { ...values, category: "other_expense", categoryName: " Pneus " },
        at,
      ),
    ).toMatchObject({ category: "other_expense", category_name: "Pneus" });
    expect(
      transactionToApi("3", "expense", { ...values, categoryName: "Pneus" }, at),
    ).toMatchObject({
      category_name: "",
    });
  });

  it("sends a category users added as its id", () => {
    expect(transactionToApi("3", "expense", { ...values, category: "4" }, at)).toMatchObject({
      category: "4",
      category_name: "",
    });
  });
});

describe("transactionErrorsFromApi", () => {
  it("puts the backend's refusals on the matching fields", () => {
    expect(
      transactionErrorsFromApi({
        transaction_date: "Dans le futur.",
        category: "Catégorie automatique.",
        customer: "Inconnu.",
        category_name: "Requis.",
      }),
    ).toEqual({
      date: "Dans le futur.",
      category: "Catégorie automatique.",
      customer: "Inconnu.",
      categoryName: "Requis.",
    });
  });
});

describe("createTransactionSchema for another expense", () => {
  it("requires the expense's name", () => {
    const schema = createTransactionSchema({
      required: "required",
      dateInvalid: "date",
      timeInvalid: "time",
      amountInvalid: "amount",
    });

    expect(
      schema.safeParse({ ...values, category: "other_expense", categoryName: " " }).error
        ?.issues[0],
    ).toMatchObject({ path: ["categoryName"], message: "required" });
    expect(
      schema.safeParse({ ...values, category: "other_expense", categoryName: "Pneus" }).success,
    ).toBe(true);
  });
});
