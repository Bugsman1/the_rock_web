import { describe, expect, it } from "vitest";
import { refiningOperationFromApi } from "@/lib/refining";
import {
  chosenRefiningsTotals,
  createNewSettlementSchema,
  newSettlementToApi,
  savedSettlementKind,
  settlementErrorsFromApi,
  settlementFromApi,
  settlementsOf,
  settlementSummaryFromApi,
} from "./settlements";
import { apiRefiningToSettle, apiSettlement } from "./settlementsTesting";

const messages = {
  amountInvalid: "amount",
  descriptionTooLong: "too long",
  shipmentRequired: "shipment",
  refiningsRequired: "refinings",
};

const values = {
  shipmentId: "1",
  grindingCostPerBag: 250,
  refiningCostPerGram: Number.NaN,
  debt: 2000.555,
  debtDescription: "  Avance  ",
  testGoldWeight: 2.5,
  includesPassengers: true,
  includesDebts: false,
  costsNotReturned: true,
  refiningIds: ["11", "12"],
};

describe("settlementFromApi", () => {
  it("reads the settlement, what the user entered for it and its totals", () => {
    const settlement = settlementFromApi(apiSettlement);

    expect(settlement).toMatchObject({
      id: "4",
      number: "STL-2026-00004",
      project: "3",
      shipmentId: "1",
      shipmentNumber: "SHP-00001",
      grindingCostPerBag: 250,
      refiningCostPerGram: 1500,
      debt: 2000,
      debtDescription: "Avance sur carburant",
      costsNotReturned: false,
      createdByName: "Sidi",
    });
    expect(settlement.totals).toEqual({
      bags: 20,
      bagsTransport: 21000,
      passengersTransport: 3000,
      unloading: 400,
      taxes: 0,
      gold: 12.25,
      testBags: 0,
      testGold: 0,
      totalGold: 12.25,
      shipmentsDebt: 250,
      grindingCost: 5000,
      refiningCost: 18375,
      extraDebt: 2000,
      grandTotal: 49625,
    });
  });
});

describe("settlement summary", () => {
  const rows = settlementSummaryFromApi([
    { project: 3, project_name: "Zouérat 1", shipments_waiting: 2, settlements_made: 5 },
  ]);

  it("reads a project's shipments waiting and settlements made from the backend's summary", () => {
    expect(settlementsOf(rows, "3")).toEqual({ project: "3", waiting: 2, settled: 5 });
  });

  it("gives zeros to a project missing from the summary", () => {
    expect(settlementsOf(rows, "9")).toEqual({ waiting: 0, settled: 0 });
  });
});

describe("createNewSettlementSchema", () => {
  const schema = createNewSettlementSchema(messages, false);

  it("accepts empty amounts and needs a shipment", () => {
    expect(schema.safeParse(values).success).toBe(true);
    expect(schema.safeParse({ ...values, shipmentId: "" }).error?.issues[0]?.message).toBe(
      "shipment",
    );
  });

  it("refuses a negative amount and a description over 200 characters", () => {
    expect(schema.safeParse({ ...values, debt: -1 }).error?.issues[0]?.message).toBe("amount");
    expect(
      schema.safeParse({ ...values, debtDescription: "a".repeat(201) }).error?.issues[0]?.message,
    ).toBe("too long");
  });
});

describe("choosing the refinings of a new partial settlement", () => {
  it("needs at least one refining", () => {
    const schema = createNewSettlementSchema(messages, true);

    expect(schema.safeParse(values).success).toBe(true);
    expect(schema.safeParse({ ...values, refiningIds: [] }).error?.issues[0]?.message).toBe(
      "refinings",
    );
  });

  it("adds up the bags and the pure gold chosen, a refining at 0 g included", () => {
    const refinings = [
      apiRefiningToSettle(11, "P3-1", "0.000"),
      apiRefiningToSettle(12, "P3-2", "0.450"),
      apiRefiningToSettle(13, "P3-3", "8.920"),
    ].map(refiningOperationFromApi);

    expect(chosenRefiningsTotals(refinings, ["11", "12"])).toEqual({ bags: 4, gold: 0.45 });
    expect(chosenRefiningsTotals(refinings, [])).toEqual({ bags: 0, gold: 0 });
  });
});

describe("savedSettlementKind", () => {
  it("saves a final settlement as a partial one while some refinings are left unticked", () => {
    expect(savedSettlementKind("final", 2, ["11"])).toBe("partial");
    expect(savedSettlementKind("final", 2, ["11", "12"])).toBe("final");
    expect(savedSettlementKind("final", 0, [])).toBe("final");
    expect(savedSettlementKind("partial", 2, ["11", "12"])).toBe("partial");
  });
});

describe("newSettlementToApi", () => {
  it("sends the customer, its kind, the shipment and every amount, empty ones as 0, and costs not returned and the test bags' gold only on a final settlement", () => {
    expect(newSettlementToApi("7", "partial", values)).toEqual({
      customer: 7,
      kind: "partial",
      shipment: 1,
      grinding_cost_per_bag: "250",
      refining_cost_per_gram: "0",
      debt: "2000.56",
      debt_description: "Avance",
      includes_passengers: true,
      includes_debts: false,
      costs_not_returned: false,
      test_gold_weight: "0.000",
      refining_operations: [11, 12],
    });
    const final = newSettlementToApi("7", "final", values);
    expect(final).not.toHaveProperty("refining_operations");
    expect(final.costs_not_returned).toBe(true);
    expect(final.test_gold_weight).toBe("2.500");
  });
});

describe("settlementErrorsFromApi", () => {
  it("puts the backend's refusals on the matching field", () => {
    expect(
      settlementErrorsFromApi({
        shipment: "Déjà réglée : SHP-00001.",
        refining_cost_per_gram: "Négatif.",
        debt_description: "Trop long.",
        refining_operations: "Choisissez-en un.",
        test_gold_weight: "Pas de sacs d'essai.",
        project: "ignoré",
      }),
    ).toEqual({
      shipmentId: "Déjà réglée : SHP-00001.",
      refiningCostPerGram: "Négatif.",
      debtDescription: "Trop long.",
      refiningIds: "Choisissez-en un.",
      testGoldWeight: "Pas de sacs d'essai.",
    });
  });
});
