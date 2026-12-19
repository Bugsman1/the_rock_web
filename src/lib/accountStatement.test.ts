import { describe, expect, it } from "vitest";
import {
  accountCategoryFromApi,
  accountDrawerFromParams,
  accountDrawerParams,
  accountStatementFromApi,
  accountTransactionErrorsFromApi,
  accountTransactionToApi,
  createAccountTransactionSchema,
  isAccountTransactionField,
  statementRangeFromParams,
  statementRangeParams,
  statementRangeToApi,
} from "./accountStatement";
import type { AccountLine } from "./accountStatement";

const line: AccountLine = {
  id: "21",
  at: "2026-12-10T09:00:00Z",
  type: "expense",
  category: "4",
  categoryName: "Carburant",
  description: "Plein",
  amount: 5000,
  balance: 15000,
  editable: true,
};

const apiStatement = {
  opening_balance: "10000.00",
  total_income: "20000.00",
  total_expense: "12000.00",
  closing_balance: "18000.00",
  transactions: [
    {
      id: 20,
      transaction_date: "2026-12-05T08:00:00Z",
      transaction_type: "income" as const,
      category: 3,
      category_name: "Location",
      description: "",
      amount: "20000.00",
      balance: "30000.00",
    },
  ],
};

describe("accountCategoryFromApi", () => {
  it("reads the category with its type", () => {
    expect(
      accountCategoryFromApi({ id: 4, name: "Carburant", transaction_type: "expense" }),
    ).toEqual({ id: "4", name: "Carburant", type: "expense" });
  });
});

describe("accountStatementFromApi", () => {
  it("reads the backend's balances and lines as they are", () => {
    const statement = accountStatementFromApi(apiStatement, () => true);

    expect(statement).toMatchObject({
      openingBalance: 10000,
      income: 20000,
      expense: 12000,
      closingBalance: 18000,
    });
    expect(statement.lines[0]).toEqual({
      id: "20",
      at: "2026-12-05T08:00:00Z",
      type: "income",
      category: "3",
      categoryName: "Location",
      description: "",
      amount: 20000,
      balance: 30000,
      editable: true,
    });
  });

  it("marks the lines its owner does not let change", () => {
    expect(accountStatementFromApi(apiStatement, () => false).lines[0]?.editable).toBe(false);
  });
});

describe("statementRangeFromParams", () => {
  it("keeps valid dates only", () => {
    expect(statementRangeFromParams(new URLSearchParams("from=2026-12-01&to=2026-12-31"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(statementRangeFromParams(new URLSearchParams("from=hier&to=2026-13-40"))).toEqual({
      from: "",
      to: "",
    });
  });

  it("drops an end before the start", () => {
    expect(statementRangeFromParams(new URLSearchParams("from=2026-12-10&to=2026-12-01"))).toEqual({
      from: "2026-12-10",
      to: "",
    });
  });
});

describe("statementRangeParams and statementRangeToApi", () => {
  it("leave out the dates not chosen", () => {
    expect(statementRangeParams({ from: "2026-12-01", to: "" }).toString()).toBe("from=2026-12-01");
    expect(statementRangeToApi({ from: "", to: "2026-12-31" })).toEqual({
      date__lte: "2026-12-31",
    });
    expect(statementRangeToApi({ from: "", to: "" })).toEqual({});
  });
});

describe("accountDrawerFromParams", () => {
  const drawerOf = (query: string) => accountDrawerFromParams(new URLSearchParams(query), [line]);

  it("opens the drawer the address asks for", () => {
    expect(drawerOf("edit=1")).toEqual({ kind: "edit" });
    expect(drawerOf("delete=1")).toEqual({ kind: "delete" });
    expect(drawerOf("add=income")).toEqual({ kind: "add", type: "income" });
    expect(drawerOf("transaction=21")).toEqual({ kind: "transaction", line });
    expect(drawerOf("deleteTransaction=21")).toEqual({ kind: "deleteTransaction", line });
  });

  it("opens nothing for an unknown type or a line not in the statement", () => {
    expect(drawerOf("add=transfer")).toBeUndefined();
    expect(drawerOf("transaction=99")).toBeUndefined();
    expect(drawerOf("")).toBeUndefined();
  });
});

describe("accountDrawerParams", () => {
  it("keeps the period with the drawer", () => {
    expect(
      accountDrawerParams({ from: "2026-12-01", to: "" }, { transaction: "21" }).toString(),
    ).toBe("from=2026-12-01&transaction=21");
  });
});

describe("createAccountTransactionSchema", () => {
  const schema = createAccountTransactionSchema({
    required: "required",
    amountInvalid: "amount",
    dateInvalid: "date",
    timeInvalid: "time",
  });
  const valid = {
    category: "4",
    amount: 5000,
    date: "2026-12-10",
    time: "09:00",
    description: "",
  };

  it("accepts a movement with a category and an amount above 0", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("requires a category and an amount above 0", () => {
    expect(schema.safeParse({ ...valid, category: "" }).error?.issues[0]?.message).toBe("required");
    expect(schema.safeParse({ ...valid, amount: 0 }).error?.issues[0]?.message).toBe("amount");
  });
});

describe("accountTransactionToApi and accountTransactionErrorsFromApi", () => {
  it("sends the category, the amount as typed and the moment", () => {
    expect(
      accountTransactionToApi(
        { category: "4", amount: 5000, date: "2026-12-10", time: "09:00", description: " Plein " },
        "2026-12-10T09:00:00Z",
      ),
    ).toEqual({
      category: 4,
      amount: "5000",
      transaction_date: "2026-12-10T09:00:00Z",
      description: "Plein",
    });
  });

  it("shows a date error on the date", () => {
    expect(accountTransactionErrorsFromApi({ transaction_date: "Dans le futur." })).toEqual({
      date: "Dans le futur.",
    });
    expect(isAccountTransactionField("description")).toBe(true);
    expect(isAccountTransactionField("vehicle")).toBe(false);
  });
});
