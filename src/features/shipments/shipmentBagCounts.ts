import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { BAG_STEP, isHalfBagCount } from "@/lib/grinding";
import { bagsToGrind } from "@/lib/shipments";
import type { ShipmentRecord } from "@/lib/shipments";

export type BagCountKind = "testBags" | "takenBackBags";

export type ArrivalBags = {
  id: string;
  number: number;
  bagCount: number;
  takenBackBags: number;
};

function currentCountOf(
  record: ShipmentRecord,
  kind: BagCountKind,
  arrival: ArrivalBags | undefined,
): number {
  return kind === "takenBackBags" && arrival !== undefined ? arrival.takenBackBags : record[kind];
}

function isBagCount(bags: number): boolean {
  return bags === 0 || isHalfBagCount(bags);
}

export function mostBagsOf(
  record: ShipmentRecord,
  kind: BagCountKind,
  arrival?: ArrivalBags,
): number {
  if (kind === "testBags") {
    return record.bagCount - record.takenBackBags - BAG_STEP;
  }

  const inGrinding = bagsToGrind(record) - record.remainingBags;
  const takenBackElsewhere = record.takenBackBags - currentCountOf(record, kind, arrival);
  const most =
    record.bagCount - record.testBags - takenBackElsewhere - Math.max(inGrinding, BAG_STEP);

  return arrival === undefined ? most : Math.min(most, arrival.bagCount);
}

export function tooManyCountOf(
  record: ShipmentRecord,
  kind: BagCountKind,
  arrival?: ArrivalBags,
): number {
  return kind === "testBags"
    ? record.bagCount - record.takenBackBags
    : mostBagsOf(record, kind, arrival);
}

export function defaultBagsOf(
  record: ShipmentRecord,
  kind: BagCountKind,
  arrival?: ArrivalBags,
): number {
  const current = currentCountOf(record, kind, arrival);

  return current > 0 ? current : Number.NaN;
}

export function createBagCountSchema(
  messages: { invalid: string; tooMany: string },
  mostBags: number,
) {
  return z.object({
    arrival: z.string(),
    bags: z
      .number({ error: messages.invalid })
      .refine(isBagCount, { message: messages.invalid, abort: true })
      .refine((bags) => bags <= mostBags, messages.tooMany),
  });
}

export type BagCountValues = z.infer<ReturnType<typeof createBagCountSchema>>;

export function bagsLeftAfter(
  record: ShipmentRecord,
  kind: BagCountKind,
  bags: number,
  arrival?: ArrivalBags,
): number | undefined {
  return isBagCount(bags) && bags <= mostBagsOf(record, kind, arrival)
    ? bagsToGrind(record) + currentCountOf(record, kind, arrival) - bags
    : undefined;
}

export function bagCountToApi(kind: BagCountKind, { bags }: Pick<BagCountValues, "bags">) {
  return kind === "testBags" ? { test_bags_count: bags } : { taken_back_bags_count: bags };
}

export function bagCountErrorsFromApi(
  kind: BagCountKind,
  errors: BackendFieldErrors,
): FieldErrors<keyof BagCountValues> {
  const message =
    (kind === "testBags" ? errors.test_bags_count : errors.taken_back_bags_count) ??
    errors.bags_count;

  return message === undefined ? {} : { bags: message };
}
