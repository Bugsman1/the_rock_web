import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { isCashStatus } from "@/lib/cashTransactions";
import type { CashStatus } from "@/lib/cashTransactions";
import { fromDecimal, toDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";
import { kindNamed } from "@/lib/resourceKinds";
import type { ResourceKind } from "@/lib/resourceKinds";
import type { SupplierChoice } from "@/lib/suppliersApi";

const NAME_MAX_LENGTH = 150;
const NOTE_MAX_LENGTH = 500;
const QUANTITY_PRECISION = 1000;

export type Resource = {
  id: string;
  project: ProjectId;
  projectName: string;
  kind: ResourceKind | undefined;
  name: string;
  initialQuantity: number;
  currentQuantity: number;
  isRefiningMaterial: boolean;
  isStockable: boolean;
  suppliers: readonly SupplierChoice[];
};

export const resourceChangeTypes = ["increase", "decrease"] as const;

export type ResourceChangeType = (typeof resourceChangeTypes)[number];

export type ResourceChange = {
  id: string;
  type: ApiSchema<"ResourceHistoryChangeTypeEnum">;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  fromRefining: boolean;
  shipmentNumber: string | undefined;
  grindingSequence: number | undefined;
  loss: number | undefined;
  supplierName: string;
  price: number | undefined;
  cashStatus: CashStatus | undefined;
  note: string;
  byName: string;
  at: IsoTimestamp;
};

export const resourceChoices = ["mercury", "other"] as const;

export type ResourceChoice = (typeof resourceChoices)[number];

const MERCURY_NAME = "Mercury";

export function chargesInitialPrice(values: { supplier: string; initialQuantity: number }) {
  return values.supplier !== "" && values.initialQuantity > 0;
}

export function buysInitialQuantity(values: { supplier: string; initialQuantity: number }) {
  return values.supplier === "" && values.initialQuantity > 0;
}

function paidPriceMissing(values: { paidFromCash: boolean }, price: number) {
  return values.paidFromCash && !(price > 0);
}

export function createResourceSchema(messages: {
  required: string;
  quantityInvalid: string;
  priceInvalid: string;
  priceAboveZero: string;
  mercuryFromList: string;
}) {
  return z
    .object({
      project: z.string().min(1, messages.required),
      choice: z.enum(resourceChoices),
      name: z.string().trim().max(NAME_MAX_LENGTH),
      initialQuantity: z.number({ error: messages.required }).min(0, messages.quantityInvalid),
      supplier: z.string(),
      initialPrice: z.union([z.nan(), z.number()]),
      paidFromCash: z.boolean(),
    })
    .refine((values) => values.choice === "mercury" || values.name !== "", {
      path: ["name"],
      message: messages.required,
      when: () => true,
    })
    .refine((values) => values.choice === "mercury" || kindNamed(values.name) !== "mercury", {
      path: ["name"],
      message: messages.mercuryFromList,
      when: () => true,
    })
    .superRefine((values, context) => {
      if (chargesInitialPrice(values) && !(values.initialPrice >= 0)) {
        context.addIssue({
          code: "custom",
          path: ["initialPrice"],
          message: messages.priceInvalid,
        });
      }

      if (
        buysInitialQuantity(values) &&
        !(Number.isNaN(values.initialPrice) || values.initialPrice >= 0)
      ) {
        context.addIssue({
          code: "custom",
          path: ["initialPrice"],
          message: messages.priceInvalid,
        });
      }

      if (buysInitialQuantity(values) && paidPriceMissing(values, values.initialPrice)) {
        context.addIssue({
          code: "custom",
          path: ["initialPrice"],
          message: messages.priceAboveZero,
        });
      }
    });
}

export type ResourceValues = z.infer<ReturnType<typeof createResourceSchema>>;

export function createResourceChangeSchema(
  messages: {
    required: string;
    quantityInvalid: string;
    quantityTooMuch: string;
    priceInvalid: string;
    priceAboveZero: string;
  },
  type: ResourceChangeType,
  available?: number,
) {
  return z
    .object({
      quantity: z.number({ error: messages.required }).positive(messages.quantityInvalid),
      note: z.string().trim().max(NOTE_MAX_LENGTH),
      fromSupplier: z.boolean(),
      supplier: z.string(),
      price: z.union([z.nan(), z.number()]),
      paidFromCash: z.boolean(),
    })
    .superRefine((values, context) => {
      if (available !== undefined && values.quantity > available) {
        context.addIssue({ code: "custom", path: ["quantity"], message: messages.quantityTooMuch });
      }

      if (values.fromSupplier && values.supplier === "") {
        context.addIssue({ code: "custom", path: ["supplier"], message: messages.required });
      }

      if (type === "increase" && !(values.price >= 0)) {
        context.addIssue({ code: "custom", path: ["price"], message: messages.priceInvalid });
      } else if (
        type === "increase" &&
        !values.fromSupplier &&
        paidPriceMissing(values, values.price)
      ) {
        context.addIssue({ code: "custom", path: ["price"], message: messages.priceAboveZero });
      }
    });
}

export type ResourceChangeValues = z.infer<ReturnType<typeof createResourceChangeSchema>>;

export function quantityAfterChange(
  current: number,
  type: ResourceChangeType,
  quantity: number,
): number | undefined {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return undefined;
  }

  const after = type === "increase" ? current + quantity : current - quantity;

  return Math.round(after * QUANTITY_PRECISION) / QUANTITY_PRECISION;
}

function supplierChoicesOf(entry: Record<string, unknown>): SupplierChoice[] {
  const { id, name } = entry;

  return typeof id === "number" && typeof name === "string" ? [{ id: String(id), name }] : [];
}

export function resourceFromApi(resource: ApiSchema<"Resource">): Resource {
  const isRefiningMaterial = resource.is_refining_material ?? false;

  return {
    id: String(resource.id),
    project: String(resource.project),
    projectName: resource.project_name,
    kind: isRefiningMaterial ? "mercury" : kindNamed(resource.name),
    name: resource.name,
    initialQuantity: fromDecimal(resource.initial_quantity ?? "0"),
    currentQuantity: fromDecimal(resource.current_quantity),
    isRefiningMaterial,
    isStockable: resource.is_stockable,
    suppliers: resource.suppliers.flatMap(supplierChoicesOf),
  };
}

function initialPurchaseToApi(values: ResourceValues) {
  if (chargesInitialPrice(values)) {
    return {
      initial_supplier: Number(values.supplier),
      initial_price: toMoneyDecimal(values.initialPrice),
      initial_paid_from_cash: false,
    };
  }

  if (buysInitialQuantity(values) && !Number.isNaN(values.initialPrice)) {
    return {
      initial_price: toMoneyDecimal(values.initialPrice),
      initial_paid_from_cash: values.paidFromCash,
    };
  }

  return { initial_paid_from_cash: false };
}

export function resourceToApi(values: ResourceValues) {
  return {
    project: Number(values.project),
    name: values.choice === "mercury" ? MERCURY_NAME : values.name,
    initial_quantity: toDecimal(values.initialQuantity),
    is_refining_material: values.choice === "mercury",
    is_stockable: true,
    ...initialPurchaseToApi(values),
  };
}

export function resourceErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof ResourceValues> {
  return {
    ...(errors.project === undefined ? {} : { project: errors.project }),
    ...(errors.initial_quantity === undefined ? {} : { initialQuantity: errors.initial_quantity }),
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.is_refining_material === undefined ? {} : { name: errors.is_refining_material }),
    ...(errors.initial_supplier === undefined ? {} : { supplier: errors.initial_supplier }),
    ...(errors.initial_price === undefined ? {} : { initialPrice: errors.initial_price }),
    ...(errors.initial_paid_from_cash === undefined
      ? {}
      : { initialPrice: errors.initial_paid_from_cash }),
  };
}

export function resourceChangeFromApi(entry: ApiSchema<"ResourceHistory">): ResourceChange {
  return {
    id: String(entry.id),
    type: entry.change_type,
    quantity: fromDecimal(entry.quantity),
    quantityBefore: fromDecimal(entry.quantity_before),
    quantityAfter: fromDecimal(entry.quantity_after),
    fromRefining: entry.refining_operation !== null,
    shipmentNumber: entry.shipment_number ?? undefined,
    grindingSequence: entry.grinding_sequence ?? undefined,
    loss: entry.loss === null ? undefined : fromDecimal(entry.loss),
    supplierName: entry.supplier_delivery === null ? "" : entry.supplier_name,
    price: entry.price === null ? undefined : fromDecimal(entry.price),
    cashStatus: isCashStatus(entry.cash_status) ? entry.cash_status : undefined,
    note: entry.note,
    byName: entry.created_by_name,
    at: entry.created_at,
  };
}

export function refiningCorrectionType(change: ResourceChange): ResourceChangeType | undefined {
  return change.fromRefining && (change.type === "increase" || change.type === "decrease")
    ? change.type
    : undefined;
}

export function resourceChangeToApi(type: ResourceChangeType, values: ResourceChangeValues) {
  return {
    quantity: toDecimal(values.quantity),
    note: values.note,
    ...(type === "increase"
      ? { price: toMoneyDecimal(values.price), paid_from_cash: values.paidFromCash }
      : { paid_from_cash: false }),
  };
}

export function supplierIncreaseToApi(resourceId: string, values: ResourceChangeValues) {
  return {
    supplier: Number(values.supplier),
    resource: Number(resourceId),
    quantity: toDecimal(values.quantity),
    price: toMoneyDecimal(values.price),
    notes: values.note,
  };
}

export function supplierIncreaseErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof ResourceChangeValues> {
  const supplier = errors.supplier ?? errors.resource;

  return {
    ...(errors.quantity === undefined ? {} : { quantity: errors.quantity }),
    ...(errors.price === undefined ? {} : { price: errors.price }),
    ...(supplier === undefined ? {} : { supplier }),
    ...(errors.notes === undefined ? {} : { note: errors.notes }),
  };
}

export function resourceChangeErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof ResourceChangeValues> {
  return {
    ...(errors.quantity === undefined ? {} : { quantity: errors.quantity }),
    ...(errors.note === undefined ? {} : { note: errors.note }),
    ...(errors.price === undefined ? {} : { price: errors.price }),
    ...(errors.paid_from_cash === undefined ? {} : { price: errors.paid_from_cash }),
  };
}
