import { describe, expect, it } from "vitest";
import {
  amountLeftAfter,
  createPaymentSchema,
  paymentErrorsFromApi,
  paymentToApi,
} from "./transportPayments";

describe("transport payments", () => {
  const paymentSchema = createPaymentSchema(
    {
      required: "required",
      dateInvalid: "date",
      timeInvalid: "time",
      amountInvalid: "amount",
      amountTooHigh: "too high",
    },
    1000,
  );
  const payment = { amount: 1000, date: "2026-10-13", time: "09:00", notes: "" };

  it("gives what will be left after a payment, only for a payment that fits", () => {
    expect(amountLeftAfter(2200, 1200)).toBe(1000);
    expect(amountLeftAfter(2200, 2200)).toBe(0);
    expect(amountLeftAfter(0.3, 0.1)).toBe(0.2);
    expect(amountLeftAfter(2200, 2500)).toBeUndefined();
    expect(amountLeftAfter(2200, Number.NaN)).toBeUndefined();
  });

  it("takes a payment above zero and up to what is left to pay", () => {
    expect(paymentSchema.safeParse(payment).success).toBe(true);
    expect(paymentSchema.safeParse({ ...payment, amount: 0 }).error?.issues[0]?.message).toBe(
      "amount",
    );
    expect(paymentSchema.safeParse({ ...payment, amount: 1000.5 }).error?.issues[0]?.message).toBe(
      "too high",
    );
  });

  it("sends a payment with its shipment and its date, and reads the backend's refusals", () => {
    expect(
      paymentToApi(
        { ...payment, amount: 1200.5, notes: "Reste" },
        "52",
        "2026-10-13T09:00:00.000Z",
      ),
    ).toEqual({
      shipment: 52,
      amount: "1200.5",
      paid_at: "2026-10-13T09:00:00.000Z",
      notes: "Reste",
    });
    expect(paymentErrorsFromApi({ shipment: "Entièrement payée." })).toEqual({
      amount: "Entièrement payée.",
    });
    expect(paymentErrorsFromApi({ amount: "Trop élevé.", paid_at: "Date invalide." })).toEqual({
      amount: "Trop élevé.",
      date: "Date invalide.",
    });
  });
});
