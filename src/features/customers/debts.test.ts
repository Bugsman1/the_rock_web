import { describe, expect, it } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import { matchesFilters, noFilters, toggleFilter } from "@/lib/filters";
import {
  createNewDebtSchema,
  createPaymentSchema,
  debtActions,
  debtBalancesFromApi,
  debtFilterFields,
  debtHistoryFromApi,
  isDebtAction,
  newDebtErrorsFromApi,
  newDebtToApi,
  paymentErrorsFromApi,
  paymentToApi,
} from "./debts";

const apiBalance: ApiSchema<"DebtBalance"> = {
  customer: 7,
  customer_name: "Ahmed",
  customer_phone: "+22222411830",
  project: 3,
  project_name: "Zouérat 1",
  total_amount: "60000.00",
  paid_amount: "20000.00",
  remaining_amount: "40000.00",
  status: "partially_paid",
};

const messages = {
  required: "required",
  amountInvalid: "amount",
  amountTooHigh: "too high",
};

function errorsOf(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("debtBalancesFromApi", () => {
  it("reads each project's amounts and status as the backend computed them", () => {
    expect(debtBalancesFromApi([apiBalance])).toEqual([
      {
        project: "3",
        projectName: "Zouérat 1",
        total: 60000,
        paid: 20000,
        remaining: 40000,
        status: "partially_paid",
      },
    ]);
  });

  it("leaves out a balance with no project, which cannot be paid or opened", () => {
    expect(debtBalancesFromApi([{ ...apiBalance, project: null, project_name: null }])).toEqual([]);
  });
});

describe("debtHistoryFromApi", () => {
  it("reads each line with who recorded it and the balance the backend computed after it", () => {
    expect(
      debtHistoryFromApi({
        type: "payment",
        id: 4,
        debt: null,
        debt_description: null,
        date: "2026-10-03T10:00:00Z",
        amount: "15000.00",
        text: "Premier versement",
        created_by_name: "Aicha",
        recorded_at: "2026-10-03T10:01:00Z",
        balance: "35000.00",
      }),
    ).toEqual({
      key: "payment-4",
      type: "payment",
      date: "2026-10-03T10:00:00Z",
      amount: 15000,
      text: "Premier versement",
      createdBy: "Aicha",
      balance: 35000,
    });
  });
});

describe("debt actions", () => {
  const [balance] = debtBalancesFromApi([apiBalance]);

  it("offers every action while something is left and only a new debt once paid", () => {
    if (balance === undefined) throw new Error("no balance");

    expect(debtActions(balance)).toEqual(["add", "decrease", "payOff"]);
    expect(debtActions({ ...balance, status: "paid" })).toEqual(["add"]);
  });

  it("keeps the balances of the chosen statuses, as the backend gives them", () => {
    const balances = debtBalancesFromApi([
      { ...apiBalance, status: "open" },
      { ...apiBalance, project: 4, status: "partially_paid" },
      { ...apiBalance, project: 5, status: "paid" },
    ]);
    const unpaid = toggleFilter(
      toggleFilter(noFilters, "status", "open"),
      "status",
      "partially_paid",
    );

    expect(
      balances
        .filter((shown) => matchesFilters(shown, debtFilterFields, unpaid))
        .map((shown) => shown.project),
    ).toEqual(["3", "4"]);
  });

  it("accepts only the known actions from the address", () => {
    expect(isDebtAction("payOff")).toBe(true);
    expect(isDebtAction("increase")).toBe(false);
    expect(isDebtAction(null)).toBe(false);
  });
});

describe("debt forms", () => {
  it("requires the project, a description and an amount above zero for a new debt", () => {
    const schema = createNewDebtSchema(messages);

    expect(errorsOf(schema.safeParse({ project: "", description: " ", amount: 0 }))).toEqual({
      project: "required",
      description: "required",
      amount: "amount",
    });
    expect(schema.safeParse({ project: "3", description: "Pièces", amount: 1500 }).success).toBe(
      true,
    );
  });

  it("refuses a payment above what is left in the project, with optional notes", () => {
    const schema = createPaymentSchema(messages, 40000);

    expect(errorsOf(schema.safeParse({ amount: 40001, notes: "" }))).toEqual({
      amount: "too high",
    });
    expect(schema.safeParse({ amount: 40000, notes: "" }).success).toBe(true);
  });
});

describe("debt requests", () => {
  it("sends the amounts as typed, with no date so the backend records now", () => {
    expect(newDebtToApi("7", { project: "3", description: " Pièces ", amount: 1500.5 })).toEqual({
      customer: 7,
      project: 3,
      description: "Pièces",
      original_amount: "1500.5",
    });
    expect(paymentToApi("7", "3", { amount: 40000, notes: " Soldé " })).toEqual({
      customer: 7,
      project: 3,
      amount: "40000",
      notes: "Soldé",
    });
  });

  it("puts the backend's refusals on the matching fields", () => {
    expect(newDebtErrorsFromApi({ original_amount: "Trop", description: "Vide" })).toEqual({
      amount: "Trop",
      description: "Vide",
    });
    expect(paymentErrorsFromApi({ amount: "Trop", notes: "Long" })).toEqual({
      amount: "Trop",
      notes: "Long",
    });
  });

  it("shows on the amount why the customer cannot pay in this project", () => {
    expect(paymentErrorsFromApi({ customer: "Rien à payer." })).toEqual({
      amount: "Rien à payer.",
    });
  });
});
