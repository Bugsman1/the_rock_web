import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { amountOrZero, fromDecimal, toDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { rowOfProject } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import type { RefiningOperation } from "@/lib/refining";

const DEBT_DESCRIPTION_MAX_LENGTH = 200;

export type SettlementTotals = {
  bags: number;
  bagsTransport: number;
  passengersTransport: number;
  unloading: number;
  taxes: number;
  gold: number;
  testBags: number;
  testGold: number;
  totalGold: number;
  shipmentsDebt: number;
  grindingCost: number;
  refiningCost: number;
  extraDebt: number;
  grandTotal: number;
};

export const settlementKinds = ["final", "partial"] as const;

export type SettlementKind = (typeof settlementKinds)[number];

export function isSettlementKind(value: string): value is SettlementKind {
  return settlementKinds.some((kind) => kind === value);
}

export type Settlement = {
  id: string;
  kind: SettlementKind;
  includesPassengers: boolean;
  includesDebts: boolean;
  costsNotReturned: boolean;
  number: string;
  customerName: string;
  customerPhone: string;
  project: ProjectId;
  projectName: string;
  shipmentId: string;
  shipmentNumber: string;
  grindingCostPerBag: number;
  refiningCostPerGram: number;
  debt: number;
  debtDescription: string;
  testGoldWeight: number;
  totals: SettlementTotals;
  createdByName: string;
  createdAt: IsoTimestamp;
};

export function settlementFromApi(settlement: ApiSchema<"Settlement">): Settlement {
  const { totals } = settlement;

  return {
    id: String(settlement.id),
    kind: settlement.kind ?? "final",
    includesPassengers: settlement.includes_passengers ?? true,
    includesDebts: settlement.includes_debts ?? true,
    costsNotReturned: settlement.costs_not_returned ?? false,
    number: settlement.number,
    customerName: settlement.customer_name,
    customerPhone: formatPhone(settlement.customer_phone),
    project: String(settlement.project),
    projectName: settlement.project_name,
    shipmentId: String(settlement.shipment),
    shipmentNumber: settlement.shipment_number,
    grindingCostPerBag: fromDecimal(settlement.grinding_cost_per_bag ?? "0"),
    refiningCostPerGram: fromDecimal(settlement.refining_cost_per_gram ?? "0"),
    debt: fromDecimal(settlement.debt ?? "0"),
    debtDescription: settlement.debt_description ?? "",
    testGoldWeight: fromDecimal(settlement.test_gold_weight ?? "0"),
    totals: {
      bags: fromDecimal(totals.bags),
      bagsTransport: fromDecimal(totals.bags_transport),
      passengersTransport: fromDecimal(totals.passengers_transport),
      unloading: fromDecimal(totals.unloading),
      taxes: fromDecimal(totals.taxes),
      gold: fromDecimal(totals.gold),
      testBags: fromDecimal(totals.test_bags),
      testGold: fromDecimal(totals.test_gold),
      totalGold: fromDecimal(totals.total_gold),
      shipmentsDebt: fromDecimal(totals.debt),
      grindingCost: fromDecimal(totals.grinding_cost),
      refiningCost: fromDecimal(totals.refining_cost),
      extraDebt: fromDecimal(totals.extra_debt),
      grandTotal: fromDecimal(totals.grand_total),
    },
    createdByName: settlement.created_by_name ?? "",
    createdAt: settlement.created_at,
  };
}

export function chosenRefiningsTotals(
  refinings: readonly RefiningOperation[],
  chosenIds: readonly string[],
): { bags: number; gold: number } {
  const chosen = refinings.filter((refining) => chosenIds.includes(refining.id));

  return {
    bags: chosen.reduce((total, refining) => total + refining.bags, 0),
    gold: chosen.reduce((total, refining) => total + (refining.goldWithoutMaterial ?? 0), 0),
  };
}

type SettlementSummary = {
  waiting: number;
  settled: number;
};

type ProjectSettlementSummary = SettlementSummary & { project: ProjectId };

export function settlementSummaryFromApi(
  rows: readonly ApiSchema<"ProjectSettlementSummary">[],
): readonly ProjectSettlementSummary[] {
  return rows.map((row) => ({
    project: String(row.project),
    waiting: row.shipments_waiting,
    settled: row.settlements_made,
  }));
}

export function settlementsOf(
  rows: readonly ProjectSettlementSummary[],
  project: ProjectId,
): SettlementSummary {
  return rowOfProject(rows, project) ?? { waiting: 0, settled: 0 };
}

type SettlementMessages = {
  amountInvalid: string;
  descriptionTooLong: string;
};

function optionalAmount(message: string) {
  return z.union([z.nan(), z.number().min(0, message)], { error: message });
}

export function createSettlementAmountsSchema(messages: SettlementMessages) {
  return z.object({
    grindingCostPerBag: optionalAmount(messages.amountInvalid),
    refiningCostPerGram: optionalAmount(messages.amountInvalid),
    debt: optionalAmount(messages.amountInvalid),
    testGoldWeight: optionalAmount(messages.amountInvalid),
    debtDescription: z
      .string()
      .trim()
      .max(DEBT_DESCRIPTION_MAX_LENGTH, messages.descriptionTooLong),
    includesPassengers: z.boolean(),
    includesDebts: z.boolean(),
    costsNotReturned: z.boolean(),
  });
}

export type SettlementAmountsValues = z.infer<ReturnType<typeof createSettlementAmountsSchema>>;

export function createNewSettlementSchema(
  messages: SettlementMessages & { shipmentRequired: string; refiningsRequired: string },
  choosingRefinings: boolean,
) {
  return createSettlementAmountsSchema(messages)
    .extend({
      shipmentId: z.string().min(1, messages.shipmentRequired),
      refiningIds: z.array(z.string()),
    })
    .refine((values) => !choosingRefinings || values.refiningIds.length > 0, {
      path: ["refiningIds"],
      message: messages.refiningsRequired,
    });
}

export type NewSettlementValues = z.infer<ReturnType<typeof createNewSettlementSchema>>;

export function settlementAmountsToApi(values: SettlementAmountsValues) {
  return {
    grinding_cost_per_bag: toMoneyDecimal(amountOrZero(values.grindingCostPerBag)),
    refining_cost_per_gram: toMoneyDecimal(amountOrZero(values.refiningCostPerGram)),
    debt: toMoneyDecimal(amountOrZero(values.debt)),
    debt_description: values.debtDescription.trim(),
    test_gold_weight: toDecimal(amountOrZero(values.testGoldWeight)),
    includes_passengers: values.includesPassengers,
    includes_debts: values.includesDebts,
    costs_not_returned: values.costsNotReturned,
  };
}

export function savedSettlementKind(
  kind: SettlementKind,
  refiningCount: number,
  chosenIds: readonly string[],
): SettlementKind {
  return kind === "final" && chosenIds.length < refiningCount ? "partial" : kind;
}

export function newSettlementToApi(
  customerId: string,
  kind: SettlementKind,
  values: NewSettlementValues,
) {
  return {
    customer: Number(customerId),
    kind,
    shipment: Number(values.shipmentId),
    ...settlementAmountsToApi(values),
    costs_not_returned: kind === "final" && values.costsNotReturned,
    test_gold_weight: toDecimal(kind === "final" ? amountOrZero(values.testGoldWeight) : 0),
    ...(kind === "partial" ? { refining_operations: values.refiningIds.map(Number) } : {}),
  };
}

export function settlementAmountsFromSettlement(settlement: Settlement): SettlementAmountsValues {
  return {
    grindingCostPerBag: settlement.grindingCostPerBag,
    refiningCostPerGram: settlement.refiningCostPerGram,
    debt: settlement.debt,
    debtDescription: settlement.debtDescription,
    testGoldWeight: settlement.testGoldWeight,
    includesPassengers: settlement.includesPassengers,
    includesDebts: settlement.includesDebts,
    costsNotReturned: settlement.costsNotReturned,
  };
}

const fieldOfApi: Readonly<Record<string, keyof NewSettlementValues>> = {
  customer: "shipmentId",
  kind: "shipmentId",
  shipment: "shipmentId",
  grinding_cost_per_bag: "grindingCostPerBag",
  refining_cost_per_gram: "refiningCostPerGram",
  debt: "debt",
  debt_description: "debtDescription",
  test_gold_weight: "testGoldWeight",
  refining_operations: "refiningIds",
};

export function settlementErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof NewSettlementValues> {
  const fieldErrors: FieldErrors<keyof NewSettlementValues> = {};

  for (const [apiField, message] of Object.entries(errors)) {
    const field = fieldOfApi[apiField];

    if (field !== undefined && fieldErrors[field] === undefined) {
      fieldErrors[field] = message;
    }
  }

  return fieldErrors;
}
