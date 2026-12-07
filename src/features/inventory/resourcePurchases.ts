import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { toMoneyDecimal } from "@/lib/format";
import type { ResourceChange } from "./resources";

export function createPurchasePaymentSchema(
  messages: { priceAboveZero: string },
  purchase: ResourceChange,
) {
  return z.object({ price: z.union([z.nan(), z.number()]) }).superRefine((values, context) => {
    if (purchase.price === undefined && !(values.price > 0)) {
      context.addIssue({ code: "custom", path: ["price"], message: messages.priceAboveZero });
    }
  });
}

export type PurchasePaymentValues = z.infer<ReturnType<typeof createPurchasePaymentSchema>>;

export function purchasePaymentToApi(purchase: ResourceChange, values: PurchasePaymentValues) {
  return purchase.price === undefined ? { price: toMoneyDecimal(values.price) } : {};
}

export function purchasePaymentErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof PurchasePaymentValues> {
  return errors.price === undefined ? {} : { price: errors.price };
}
