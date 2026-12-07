import { describe, expect, it } from "vitest";
import { createFundingSchema, fundingErrorsFromApi, fundingToApi } from "./dailyFunding";

describe("daily cash funding", () => {
  it("requires a positive amount, notes are optional", () => {
    const schema = createFundingSchema({
      required: "Requis",
      dateInvalid: "Date invalide",
      timeInvalid: "Heure invalide",
      amountInvalid: "Montant invalide",
    });

    expect(
      schema.safeParse({ amount: 5000, date: "2026-12-05", time: "08:00", notes: "" }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ amount: -1, date: "2026-12-05", time: "08:00", notes: "" }).success,
    ).toBe(false);
  });

  it("sends the funding and reads the backend's field errors back", () => {
    expect(
      fundingToApi(
        "3",
        { amount: 5000, date: "2026-12-05", time: "08:00", notes: " Semaine " },
        "2026-12-05T08:00:00Z",
      ),
    ).toEqual({ project: 3, amount: "5000", funded_at: "2026-12-05T08:00:00Z", notes: "Semaine" });
    expect(fundingErrorsFromApi({ amount: "Trop", funded_at: "Date" })).toEqual({
      amount: "Trop",
      date: "Date",
    });
  });
});
