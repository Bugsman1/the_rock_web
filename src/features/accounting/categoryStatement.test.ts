import { describe, expect, it } from "vitest";
import {
  categoryFromParams,
  categoryStatementFromApi,
  categoryStatementParams,
} from "./categoryStatement";

const line = {
  id: 31,
  transaction_date: "2026-11-05T10:00:00Z",
  transaction_type: "expense",
  category: "fuel",
  category_display: "Carburant",
  category_name: "",
  description: "Gasoil",
  party_name: "Sidi Fournitures",
  project: 3,
  project_name: "Zouérat 1",
  cash_box: "project",
  source: "manual",
  amount: "15000.00",
  balance: "-15000.00",
};

describe("categoryFromParams", () => {
  it("accepts a built-in category or the id of a custom one", () => {
    expect(categoryFromParams(new URLSearchParams("category=fuel"))).toBe("fuel");
    expect(categoryFromParams(new URLSearchParams("category=grinding_income"))).toBe(
      "grinding_income",
    );
    expect(categoryFromParams(new URLSearchParams("category=12"))).toBe("12");
  });

  it("rejects a missing or malformed category", () => {
    expect(categoryFromParams(new URLSearchParams())).toBeUndefined();
    expect(categoryFromParams(new URLSearchParams("category=Fuel%20x"))).toBeUndefined();
    expect(categoryFromParams(new URLSearchParams("category=../12"))).toBeUndefined();
  });
});

describe("categoryStatementParams", () => {
  it("keeps the period and names the category", () => {
    expect(
      categoryStatementParams("fuel", { from: "2026-11-01", to: "2026-11-30" }).toString(),
    ).toBe("from=2026-11-01&to=2026-11-30&category=fuel");
  });
});

describe("categoryStatementFromApi", () => {
  it("reads the totals and each line, naming a custom category by its own name", () => {
    const statement = categoryStatementFromApi({
      label: "Carburant",
      categories: [{ id: 1, value: "fuel", label: "Carburant", transaction_type: "expense" }],
      opening_balance: "0.00",
      total_income: "0.00",
      total_expense: "16000.00",
      closing_balance: "-16000.00",
      transactions: [
        line,
        { ...line, id: 32, category: "12", category_name: "Gasoil chantier", amount: "1000.00" },
      ],
    });

    expect(statement).toMatchObject({
      label: "Carburant",
      openingBalance: 0,
      income: 0,
      expense: 16000,
      closingBalance: -16000,
    });
    expect(statement.lines).toEqual([
      {
        id: "31",
        at: "2026-11-05T10:00:00Z",
        type: "expense",
        categoryName: "Carburant",
        description: "Gasoil",
        partyName: "Sidi Fournitures",
        amount: 15000,
        balance: -15000,
      },
      expect.objectContaining({ id: "32", categoryName: "Gasoil chantier", amount: 1000 }),
    ]);
  });
});
