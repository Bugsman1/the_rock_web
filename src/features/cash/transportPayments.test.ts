import { describe, expect, it } from "vitest";
import {
  amountLeftAfter,
  amountLeftFor,
  createPaymentSchema,
  firstPartToPay,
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
      amountTooHigh: (left) => `too high: ${left}`,
    },
    { amountLeft: 1000, driversLeft: undefined },
  );
  const payment = {
    part: "all" as const,
    amount: 1000,
    date: "2026-10-13",
    time: "09:00",
    notes: "",
  };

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
      "too high: 1000",
    );
  });

  it("pays one driver when the passengers travel apart, each up to what is left for that driver", () => {
    const apart = { amountLeft: 2200, driversLeft: { bags: 2000, passengers: 200 } };
    const apartSchema = createPaymentSchema(
      {
        required: "required",
        dateInvalid: "date",
        timeInvalid: "time",
        amountInvalid: "amount",
        amountTooHigh: (left) => `too high: ${left}`,
      },
      apart,
    );

    expect(firstPartToPay(apart)).toBe("bags");
    expect(firstPartToPay({ ...apart, driversLeft: { bags: 0, passengers: 200 } })).toBe(
      "passengers",
    );
    expect(amountLeftFor(apart, "bags")).toBe(2000);
    expect(amountLeftFor(apart, "passengers")).toBe(200);
    expect(apartSchema.safeParse({ ...payment, part: "bags", amount: 2000 }).success).toBe(true);
    expect(
      apartSchema.safeParse({ ...payment, part: "passengers", amount: 500 }).error?.issues[0]
        ?.message,
    ).toBe("too high: 200");
  });

  it("pays the whole transport when the passengers came with the bags", () => {
    const together = { amountLeft: 2200, driversLeft: undefined };

    expect(firstPartToPay(together)).toBe("all");
    expect(amountLeftFor(together, "all")).toBe(2200);
    expect(amountLeftFor(together, "bags")).toBe(0);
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
      part: "all",
      paid_at: "2026-10-13T09:00:00.000Z",
      notes: "Reste",
    });
    expect(paymentErrorsFromApi({ shipment: "Entièrement payée." })).toEqual({
      amount: "Entièrement payée.",
    });
    expect(paymentErrorsFromApi({ part: "Choisissez le chauffeur." })).toEqual({
      part: "Choisissez le chauffeur.",
    });
    expect(paymentErrorsFromApi({ amount: "Trop élevé.", paid_at: "Date invalide." })).toEqual({
      amount: "Trop élevé.",
      date: "Date invalide.",
    });
  });
});
