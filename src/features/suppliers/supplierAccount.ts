import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { requiredIsoDate, requiredTime } from "@/lib/datetime";
import { fromDecimal, toDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { kindNamed } from "@/lib/resourceKinds";
import type { SuppliedResource } from "./suppliers";

const NOTE_MAX_LENGTH = 500;

export type AccountEntry = {
  key: string;
  type: ApiSchema<"SupplierHistoryEntryTypeEnum">;
  id: string;
  at: IsoTimestamp;
  amount: number;
  resourceId: string | undefined;
  /** A delivery's project, when known: it decides which deliveries fit on one invoice. */
  projectId: string | undefined;
  resource: Pick<SuppliedResource, "kind" | "name"> | undefined;
  quantity: number | undefined;
  /** Shared by the deliveries recorded together; null for one recorded alone and for payments. */
  batch: string | null;
  isInitial: boolean;
  note: string;
  byName: string | null;
  balance: number;
};

export type SupplierPayment = {
  id: string;
  project: string;
  amount: number;
  at: IsoTimestamp;
  note: string;
};

export type SupplierDelivery = {
  id: string;
  resource: SuppliedResource;
  quantity: number;
  price: number;
  at: IsoTimestamp;
  note: string;
  isInitial: boolean;
};

type DateTimeMessages = { required: string; dateInvalid: string; timeInvalid: string };

export function createPaymentSchema(messages: DateTimeMessages & { amountInvalid: string }) {
  return z.object({
    project: z.string().min(1, messages.required),
    amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
    date: requiredIsoDate(messages),
    time: requiredTime(messages),
    note: z.string().trim().max(NOTE_MAX_LENGTH),
  });
}

export type PaymentValues = z.infer<ReturnType<typeof createPaymentSchema>>;

export function createDeliverySchema(
  messages: DateTimeMessages & { quantityInvalid: string; priceInvalid: string },
) {
  return z.object({
    resource: z.string().min(1, messages.required),
    quantity: z.number({ error: messages.quantityInvalid }).positive(messages.quantityInvalid),
    price: z.number({ error: messages.priceInvalid }).min(0, messages.priceInvalid),
    date: requiredIsoDate(messages),
    time: requiredTime(messages),
    note: z.string().trim().max(NOTE_MAX_LENGTH),
  });
}

export type DeliveryValues = z.infer<ReturnType<typeof createDeliverySchema>>;

/** The most deliveries one invoice takes. */
export const INVOICE_MAX_DELIVERIES = 100;

/** The history gives a delivery's resource, not its project: read it from the supplier's. */
export function withProjects(
  entries: readonly AccountEntry[],
  resources: readonly SuppliedResource[],
): readonly AccountEntry[] {
  return entries.map((entry) => ({
    ...entry,
    projectId: resources.find((resource) => resource.id === entry.resourceId)?.projectId,
  }));
}

export function createDeliveriesSchema(
  messages: DateTimeMessages & { quantityInvalid: string; priceInvalid: string },
) {
  const { resource, quantity, date, time, note } = createDeliverySchema(messages).shape;
  const price = z.union([z.nan(), z.number().min(0, messages.priceInvalid)], {
    error: messages.priceInvalid,
  });

  return z.object({
    project: z.string(),
    date,
    time,
    note,
    rows: z.array(z.object({ resource, quantity, price })),
  });
}

export type DeliveriesValues = z.infer<ReturnType<typeof createDeliveriesSchema>>;

export type DeliveryRow = DeliveriesValues["rows"][number];

export type AccountRow =
  | { kind: "entry"; key: string; entry: AccountEntry; grouped: boolean }
  | { kind: "group"; key: string; batch: string; entries: readonly AccountEntry[] };

/** A batch's deliveries from the first counted to the last, whichever way they are listed:
 * the history comes newest first, the statement oldest first. */
export function oldestFirst(lines: readonly AccountEntry[]): readonly AccountEntry[] {
  return lines.toSorted(
    (one, other) => Date.parse(one.at) - Date.parse(other.at) || Number(one.id) - Number(other.id),
  );
}

/** The lines of a batch become one row where its first line stands, followed by them when it
 * is open. Read by batch, not by neighbours: dates can set its lines apart. A batch with one
 * line listed stays a plain row. */
export function accountRows(
  entries: readonly AccountEntry[],
  opened: ReadonlySet<string>,
): readonly AccountRow[] {
  const batches = new Map<string, AccountEntry[]>();

  for (const entry of entries) {
    if (entry.batch === null) continue;

    batches.set(entry.batch, [...(batches.get(entry.batch) ?? []), entry]);
  }

  return entries.flatMap((entry): AccountRow[] => {
    const { batch } = entry;
    const lines = batch === null ? undefined : batches.get(batch);

    if (batch === null || lines === undefined || lines.length < 2) {
      return [{ kind: "entry", key: entry.key, entry, grouped: false }];
    }

    if (lines[0] !== entry) return [];

    const group: AccountRow = { kind: "group", key: `batch-${batch}`, batch, entries: lines };

    return opened.has(batch)
      ? [
          group,
          ...lines.map((line): AccountRow => ({
            kind: "entry",
            key: line.key,
            entry: line,
            grouped: true,
          })),
        ]
      : [group];
  });
}

const paymentFields: readonly (keyof PaymentValues)[] = [
  "project",
  "amount",
  "date",
  "time",
  "note",
];

export function isPaymentField(value: string): value is keyof PaymentValues {
  return paymentFields.some((field) => field === value);
}

const deliveryFields: readonly (keyof DeliveryValues)[] = [
  "resource",
  "quantity",
  "price",
  "date",
  "time",
  "note",
];

export function isDeliveryField(value: string): value is keyof DeliveryValues {
  return deliveryFields.some((field) => field === value);
}

export function accountEntryFromApi(entry: ApiSchema<"SupplierHistoryEntry">): AccountEntry {
  return {
    key: `${entry.type}-${String(entry.id)}`,
    type: entry.type,
    id: String(entry.id),
    at: entry.date,
    amount: fromDecimal(entry.amount),
    resourceId: entry.resource === null ? undefined : String(entry.resource),
    projectId: undefined,
    resource:
      entry.resource_name === null
        ? undefined
        : { kind: kindNamed(entry.resource_name), name: entry.resource_name },
    quantity: entry.quantity === null ? undefined : fromDecimal(entry.quantity),
    batch: entry.batch,
    isInitial: entry.is_initial,
    note: entry.notes,
    byName: entry.created_by_name,
    balance: fromDecimal(entry.balance),
  };
}

export function paymentFromApi(payment: ApiSchema<"SupplierPayment">): SupplierPayment {
  return {
    id: String(payment.id),
    project: payment.project === null ? "" : String(payment.project),
    amount: fromDecimal(payment.amount),
    at: payment.paid_at ?? payment.created_at,
    note: payment.notes ?? "",
  };
}

export function deliveryFromApi(delivery: ApiSchema<"SupplierDelivery">): SupplierDelivery {
  return {
    id: String(delivery.id),
    resource: {
      id: String(delivery.resource),
      kind: kindNamed(delivery.resource_name),
      name: delivery.resource_name,
      projectId: String(delivery.project),
      projectName: delivery.project_name,
    },
    quantity: fromDecimal(delivery.quantity),
    price: fromDecimal(delivery.price ?? "0"),
    at: delivery.delivered_at ?? delivery.created_at,
    note: delivery.notes ?? "",
    isInitial: delivery.is_initial,
  };
}

export function paymentToApi(values: PaymentValues, at: IsoTimestamp) {
  return {
    project: Number(values.project),
    amount: toMoneyDecimal(values.amount),
    paid_at: at,
    notes: values.note,
  };
}

export function deliveryChangesToApi(values: DeliveryValues, at: IsoTimestamp, isInitial: boolean) {
  return {
    ...(isInitial ? {} : { quantity: toDecimal(values.quantity) }),
    price: toMoneyDecimal(values.price),
    delivered_at: at,
    notes: values.note,
  };
}

export function newDeliveriesToApi(
  supplierId: string,
  { rows, note }: DeliveriesValues,
  at: IsoTimestamp,
) {
  return {
    supplier: Number(supplierId),
    deliveries: rows.map((row) => ({
      // The price is optional on a new delivery: left out when empty.
      ...(Number.isNaN(row.price) ? {} : { price: toMoneyDecimal(row.price) }),
      delivered_at: at,
      notes: note,
      resource: Number(row.resource),
      quantity: toDecimal(row.quantity),
    })),
  };
}

export function paymentErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof PaymentValues> {
  return {
    ...(errors.project === undefined ? {} : { project: errors.project }),
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...(errors.paid_at === undefined ? {} : { date: errors.paid_at }),
    ...(errors.notes === undefined ? {} : { note: errors.notes }),
  };
}

export function deliveryErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof DeliveryValues> {
  return {
    ...(errors.resource === undefined ? {} : { resource: errors.resource }),
    ...(errors.quantity === undefined ? {} : { quantity: errors.quantity }),
    ...(errors.price === undefined ? {} : { price: errors.price }),
    ...(errors.delivered_at === undefined ? {} : { date: errors.delivered_at }),
    ...(errors.notes === undefined ? {} : { note: errors.notes }),
  };
}

const fieldErrorsSchema = z.record(z.string(), z.array(z.string()));

/** A refused bulk create: {"deliveries": [{}, {"resource": ["..."]}]} by row, or messages
 * about them all under "deliveries". */
const bulkErrorsSchema = z.object({
  deliveries: z.union([
    z.array(z.string()),
    z.array(fieldErrorsSchema),
    z.object({ non_field_errors: z.array(z.string()) }),
  ]),
});

export function bulkDeliveryErrorsFromApi(body: unknown): {
  rows: readonly FieldErrors<keyof DeliveryValues>[];
  message: string | undefined;
} {
  const parsed = bulkErrorsSchema.safeParse(body);
  const errors = parsed.success ? parsed.data.deliveries : [];
  const list = Array.isArray(errors) ? errors : errors.non_field_errors;
  const messages = list.filter((item) => typeof item === "string");
  const rows = list
    .filter((item) => typeof item !== "string")
    .map((row) =>
      deliveryErrorsFromApi(
        Object.fromEntries(
          Object.entries(row).flatMap(([field, [message]]) =>
            message === undefined ? [] : [[field, message]],
          ),
        ),
      ),
    );

  return { rows, message: messages.length === 0 ? undefined : messages.join(" ") };
}
