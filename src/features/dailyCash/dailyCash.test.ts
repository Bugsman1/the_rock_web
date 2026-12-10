import { describe, expect, it } from "vitest";
import {
  dailyBalanceFromApi,
  dailyMovementFromApi,
  isSpendEditable,
  spendErrorsFromApi,
  spendFormValues,
  spendToApi,
  createSpendSchema,
} from "./dailyCash";
import { apiDailyBalance, apiFunding, apiSpend } from "./dailyCashTesting";

const messages = {
  required: "Requis",
  dateInvalid: "Date invalide",
  timeInvalid: "Heure invalide",
  amountInvalid: "Montant invalide",
};

describe("daily cash", () => {
  it("reads a project's daily balance", () => {
    expect(dailyBalanceFromApi(apiDailyBalance)).toEqual({
      project: "3",
      projectName: "Zouérat 1",
      balance: 15500,
      pendingExpense: 1500,
      available: 14000,
    });
  });

  it("reads a movement and tells a spend written by hand from a funding or a driver's payment", () => {
    expect(dailyMovementFromApi(apiSpend)).toMatchObject({
      id: "21",
      type: "expense",
      amount: 1500,
      byName: "Mariem",
      handWritten: true,
    });
    expect(dailyMovementFromApi(apiFunding).handWritten).toBe(false);
    expect(dailyMovementFromApi({ ...apiSpend, category: "transport_expense" }).handWritten).toBe(
      false,
    );
  });

  it("lets a spend written by hand be changed until it is rejected or cancelled", () => {
    const spend = (changes: Partial<typeof apiSpend>) =>
      isSpendEditable(dailyMovementFromApi({ ...apiSpend, ...changes }));

    expect(spend({ status: "approved" })).toBe(true);
    expect(spend({ status: "pending" })).toBe(true);
    expect(spend({ status: "rejected" })).toBe(false);
    expect(spend({ status: "cancelled" })).toBe(false);
    expect(spend({ status: "approved", category: "transport_expense" })).toBe(false);
    expect(isSpendEditable(dailyMovementFromApi(apiFunding))).toBe(false);
  });

  it("requires a positive amount and a description", () => {
    const schema = createSpendSchema(messages);
    const result = schema.safeParse({
      amount: 0,
      date: "2026-12-05",
      time: "09:30",
      description: " ",
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Montant invalide",
      "Requis",
    ]);
  });

  it("starts a new spend empty and an edited one from its values", () => {
    const empty = spendFormValues(undefined, new Date(2026, 11, 5, 10, 15));
    expect(empty).toEqual({
      amount: Number.NaN,
      date: "2026-12-05",
      time: "10:15",
      description: "",
    });
    expect(spendFormValues(dailyMovementFromApi(apiSpend), new Date())).toMatchObject({
      amount: 1500,
      description: "Thé et sucre",
    });
  });

  it("sends a spend and reads the backend's field errors back", () => {
    expect(
      spendToApi(
        "3",
        { amount: 800, date: "2026-12-05", time: "10:15", description: " Pain " },
        "2026-12-05T10:15:00Z",
      ),
    ).toEqual({
      project: 3,
      amount: "800",
      transaction_date: "2026-12-05T10:15:00Z",
      description: "Pain",
    });
    expect(spendErrorsFromApi({ amount: "Trop", transaction_date: "Date", notes: "x" })).toEqual({
      amount: "Trop",
      date: "Date",
    });
  });
});
