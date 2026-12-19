import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { BAG_STEP, isHalfBagCount } from "@/lib/grinding";
import { bagsToGrind } from "@/lib/shipments";
import type { ShipmentRecord } from "@/lib/shipments";

export type BagCountKind = "testBags" | "takenBackBags";

function isBagCount(bags: number): boolean {
  return bags === 0 || isHalfBagCount(bags);
}

export function mostBagsOf(record: ShipmentRecord, kind: BagCountKind): number {
  if (kind === "testBags") {
    return record.bagCount - record.takenBackBags - BAG_STEP;
  }

  const inGrinding = bagsToGrind(record) - record.remainingBags;

  return record.bagCount - record.testBags - Math.max(inGrinding, BAG_STEP);
}

export function tooManyCountOf(record: ShipmentRecord, kind: BagCountKind): number {
  return kind === "testBags" ? record.bagCount - record.takenBackBags : mostBagsOf(record, kind);
}

export function createBagCountSchema(
  messages: { invalid: string; tooMany: string },
  mostBags: number,
) {
  return z.object({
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
): number | undefined {
  return isBagCount(bags) && bags <= mostBagsOf(record, kind)
    ? bagsToGrind(record) + record[kind] - bags
    : undefined;
}

export function bagCountToApi(kind: BagCountKind, { bags }: BagCountValues) {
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
