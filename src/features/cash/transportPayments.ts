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

type PaymentTarget = Pick<ShipmentRecord, "firstAmountLeft" | "driversLeft" | "laterArrivalsLeft">;

const paymentParts = ["all", "bags", "passengers"] as const satisfies readonly PaymentPart[];

export const FIRST_ARRIVAL = "";

export function firstPartToPay(shipment: PaymentTarget): PaymentPart {
  if (shipment.driversLeft === undefined) {
    return "all";
  }

  return shipment.driversLeft.bags > 0 ? "bags" : "passengers";
}

export function firstArrivalToPay(shipment: PaymentTarget): string {
  const later = shipment.laterArrivalsLeft.find((arrival) => arrival.amountLeft > 0);

  return shipment.firstAmountLeft > 0 || later === undefined ? FIRST_ARRIVAL : later.id;
}

function paidPart(arrival: string, part: PaymentPart): PaymentPart {
  return arrival === FIRST_ARRIVAL ? part : "all";
}

export function amountLeftFor(shipment: PaymentTarget, arrival: string, part: PaymentPart): number {
  if (arrival !== FIRST_ARRIVAL) {
    return shipment.laterArrivalsLeft.find((later) => later.id === arrival)?.amountLeft ?? 0;
  }

  if (shipment.driversLeft === undefined) {
    return part === "all" ? shipment.firstAmountLeft : 0;
  }

  return part === "all" ? 0 : shipment.driversLeft[part];
}

function isArrivalOf(shipment: PaymentTarget, arrival: string): boolean {
  return (
    arrival === FIRST_ARRIVAL || shipment.laterArrivalsLeft.some((later) => later.id === arrival)
  );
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
      arrival: z.string().refine((arrival) => isArrivalOf(shipment, arrival)),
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
      const left = amountLeftFor(shipment, values.arrival, values.part);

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
    part: paidPart(values.arrival, values.part),
    arrival: values.arrival === FIRST_ARRIVAL ? null : Number(values.arrival),
    paid_at: paidAt,
    notes: values.notes,
  };
}

export function paymentErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof PaymentValues> {
  const amount = errors.amount ?? errors.shipment;

  return {
    ...(amount === undefined ? {} : { amount }),
    ...(errors.part === undefined ? {} : { part: errors.part }),
    ...(errors.arrival === undefined ? {} : { arrival: errors.arrival }),
    ...(errors.paid_at === undefined ? {} : { date: errors.paid_at }),
    ...(errors.notes === undefined ? {} : { notes: errors.notes }),
  };
}
