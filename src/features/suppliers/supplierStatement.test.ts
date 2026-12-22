import { describe, expect, it } from "vitest";
import { apiStatement } from "./suppliersTesting";
import { supplierStatementFromApi } from "./supplierStatement";

describe("supplierStatementFromApi", () => {
  it("reads the period's balances, resources and operations from the backend", () => {
    const statement = supplierStatementFromApi(apiStatement);

    expect(statement).toMatchObject({
      openingBalance: 200,
      paid: 1000,
      delivered: 1300,
      closingBalance: -100,
      resources: [
        {
          key: "2-3",
          resource: { kind: "mercury", name: "mercury" },
          projectName: "Zouérat 1",
          quantity: 100,
          amount: 1300,
        },
      ],
    });
    expect(statement.entries.map((entry) => [entry.type, entry.balance])).toEqual([
      ["payment", 1000],
      ["delivery", -300],
    ]);
  });
});
