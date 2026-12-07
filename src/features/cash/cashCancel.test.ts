import { describe, expect, it } from "vitest";
import { transactionFromApi } from "@/lib/cashTransactions";
import { cancelErrorsFromApi, createCancelSchema, isCancellable } from "./cash";
import { apiTransaction, automaticTransaction } from "./cashTesting";

const manual = transactionFromApi(apiTransaction);

describe("isCancellable", () => {
  it("cancels a manual movement that is pending or approved", () => {
    expect(isCancellable(manual)).toBe(true);
    expect(isCancellable({ ...manual, status: "approved" })).toBe(true);
  });

  it("never cancels an automatic, rejected or already cancelled movement", () => {
    expect(isCancellable(transactionFromApi(automaticTransaction))).toBe(false);
    expect(isCancellable({ ...manual, status: "rejected" })).toBe(false);
    expect(isCancellable({ ...manual, status: "cancelled" })).toBe(false);
  });
});

describe("createCancelSchema", () => {
  it("takes an optional reason of at most 255 characters", () => {
    const schema = createCancelSchema();

    expect(schema.safeParse({ reason: "" }).success).toBe(true);
    expect(schema.safeParse({ reason: "x".repeat(255) }).success).toBe(true);
    expect(schema.safeParse({ reason: "x".repeat(256) }).success).toBe(false);
  });
});

describe("cancelErrorsFromApi", () => {
  it("puts the backend's reason error on the reason", () => {
    expect(cancelErrorsFromApi({ reason: "Trop long." })).toEqual({ reason: "Trop long." });
    expect(cancelErrorsFromApi({})).toEqual({});
  });
});

describe("transactionFromApi for a cancelled movement", () => {
  it("reads who cancelled it, when, and why", () => {
    expect(
      transactionFromApi({
        ...apiTransaction,
        status: "cancelled",
        cancelled_at: "2026-11-30T10:00:00Z",
        cancelled_by_name: "Sidi",
        cancel_reason: "Saisie en double",
      }),
    ).toMatchObject({
      status: "cancelled",
      reviewedAt: "2026-11-30T10:00:00Z",
      reviewedByName: "Sidi",
      cancelReason: "Saisie en double",
    });
  });
});
