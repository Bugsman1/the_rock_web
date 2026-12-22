import { describe, expect, it } from "vitest";
import {
  amountLeftAfter,
  amountLeftFor,
  createPaymentSchema,
  FIRST_ARRIVAL,
  firstArrivalToPay,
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
    { firstAmountLeft: 1000, driversLeft: undefined, laterArrivalsLeft: [] },
  );
  const payment = {
    arrival: "",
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
    const apart = {
      firstAmountLeft: 2200,
      driversLeft: { bags: 2000, passengers: 200 },
      laterArrivalsLeft: [],
    };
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
    expect(amountLeftFor(apart, "", "bags")).toBe(2000);
    expect(amountLeftFor(apart, "", "passengers")).toBe(200);
    expect(apartSchema.safeParse({ ...payment, part: "bags", amount: 2000 }).success).toBe(true);
    expect(
      apartSchema.safeParse({ ...payment, part: "passengers", amount: 500 }).error?.issues[0]
        ?.message,
    ).toBe("too high: 200");
  });

  it("pays the whole transport when the passengers came with the bags", () => {
    const together = { firstAmountLeft: 2200, driversLeft: undefined, laterArrivalsLeft: [] };

    expect(firstPartToPay(together)).toBe("all");
    expect(amountLeftFor(together, "", "all")).toBe(2200);
    expect(amountLeftFor(together, "", "bags")).toBe(0);
  });

  it("pays a later arrival's driver its whole transport, up to what is left for that arrival", () => {
    const arrivals = {
      firstAmountLeft: 0,
      driversLeft: { bags: 0, passengers: 0 },
      laterArrivalsLeft: [
        { id: "7", number: 2, amountLeft: 0 },
        { id: "9", number: 3, amountLeft: 900 },
      ],
    };
    const arrivalsSchema = createPaymentSchema(
      {
        required: "required",
        dateInvalid: "date",
        timeInvalid: "time",
        amountInvalid: "amount",
        amountTooHigh: (left) => `too high: ${left}`,
      },
      arrivals,
    );

    expect(firstArrivalToPay(arrivals)).toBe("9");
    expect(firstArrivalToPay({ ...arrivals, firstAmountLeft: 100 })).toBe(FIRST_ARRIVAL);
    expect(amountLeftFor(arrivals, "9", "bags")).toBe(900);
    expect(arrivalsSchema.safeParse({ ...payment, arrival: "9", amount: 900 }).success).toBe(true);
    expect(
      arrivalsSchema.safeParse({ ...payment, arrival: "9", amount: 950 }).error?.issues[0]?.message,
    ).toBe("too high: 900");
    expect(arrivalsSchema.safeParse({ ...payment, arrival: "8", amount: 10 }).success).toBe(false);
    expect(
      paymentToApi(
        { ...payment, arrival: "9", part: "bags", amount: 900 },
        "52",
        "2026-10-13T09:00:00.000Z",
      ),
    ).toEqual(expect.objectContaining({ arrival: 9, part: "all", amount: "900" }));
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
      arrival: null,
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
