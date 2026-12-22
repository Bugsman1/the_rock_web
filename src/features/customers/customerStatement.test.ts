import { describe, expect, it } from "vitest";
import { customerStatementFromApi } from "./customerStatement";
import { apiStatement } from "./customersTesting";

describe("customerStatementFromApi", () => {
  it("reads the period's balances, lines and settlements from the backend", () => {
    const statement = customerStatementFromApi(apiStatement);

    expect(statement).toMatchObject({
      openingBalance: 5000,
      debts: 30000,
      paid: 10000,
      closingBalance: 25000,
      status: "owed",
      settlementsDue: 8000,
    });
    expect(statement.lines.map((line) => [line.key, line.balance, line.byName])).toEqual([
      ["debt-4", 35000, "Aicha"],
      ["payment-9", 25000, ""],
    ]);
  });

  it("gives a settlement's result as a profit, a loss below 0, or nothing before its return", () => {
    const [settlement] = apiStatement.settlements;
    const resultOf = (changes: object) =>
      settlement === undefined
        ? undefined
        : customerStatementFromApi({
            ...apiStatement,
            settlements: [{ ...settlement, ...changes }],
          }).settlements[0];

    expect(resultOf({})).toMatchObject({ result: -500, returnAmount: 4000 });
    expect(resultOf({ loss: null, profit: "700.00" })?.result).toBe(700);
    expect(resultOf({ loss: null, return_amount: null })).toMatchObject({
      result: undefined,
      returnAmount: undefined,
    });
  });
});
