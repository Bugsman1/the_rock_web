import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { isIsoDate, isTimeValue } from "@/lib/datetime";
import { roundMoney, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { PaymentPart, ShipmentRecord } from "@/lib/shipments";

const NOTES_MAX_LENGTH = 1000;

export function amountLeftAfter(amountLeft: number, payment: number): number | undefined {
  return Number.isFinite(payment) && payment > 0 && payment <= amountLeft
    ? roundMoney(amountLeft - payment)
    : undefined;
}

type PaymentTarget = Pick<ShipmentRecord, "amountLeft" | "driversLeft">;

const paymentParts = ["all", "bags", "passengers"] as const satisfies readonly PaymentPart[];

export function firstPartToPay(shipment: PaymentTarget): PaymentPart {
  if (shipment.driversLeft === undefined) {
    return "all";
  }

  return shipment.driversLeft.bags > 0 ? "bags" : "passengers";
}

export function amountLeftFor(shipment: PaymentTarget, part: PaymentPart): number {
  if (shipment.driversLeft === undefined) {
    return part === "all" ? shipment.amountLeft : 0;
  }

  return part === "all" ? 0 : shipment.driversLeft[part];
}

export function createPaymentSchema(
  messages: {
    required: string;
    dateInvalid: string;
    timeInvalid: string;
    amountInvalid: string;
    amountTooHigh: (left: number) => string;
  },
  shipment: PaymentTarget,
) {
  return z
    .object({
      part: z.enum(paymentParts),
      amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
      date: z
        .string()
        .min(1, { message: messages.required, abort: true })
        .refine(isIsoDate, messages.dateInvalid),
      time: z
        .string()
        .min(1, { message: messages.required, abort: true })
        .refine(isTimeValue, messages.timeInvalid),
      notes: z.string().trim().max(NOTES_MAX_LENGTH),
    })
    .superRefine((values, context) => {
      const left = amountLeftFor(shipment, values.part);

      if (values.amount > left) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: messages.amountTooHigh(left),
        });
      }
    });
}

export type PaymentValues = z.infer<ReturnType<typeof createPaymentSchema>>;

export function paymentToApi(values: PaymentValues, shipmentId: string, paidAt: IsoTimestamp) {
  return {
    shipment: Number(shipmentId),
    amount: toMoneyDecimal(values.amount),
    part: values.part,
    paid_at: paidAt,
    notes: values.notes,
  };
}

export function paymentErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof PaymentValues> {
  const amount = errors.amount ?? errors.shipment;

  return {
    ...(amount === undefined ? {} : { amount }),
    ...(errors.part === undefined ? {} : { part: errors.part }),
    ...(errors.paid_at === undefined ? {} : { date: errors.paid_at }),
    ...(errors.notes === undefined ? {} : { notes: errors.notes }),
  };
}
