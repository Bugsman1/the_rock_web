import { describe, expect, it } from "vitest";
import {
  cancelReasonErrorsFromApi,
  cancelReasonToApi,
  createCancelReasonSchema,
} from "./cancelReason";

describe("cancel reason", () => {
  it("takes an optional reason and sends it trimmed", () => {
    const schema = createCancelReasonSchema();

    expect(schema.safeParse({ reason: "" }).success).toBe(true);
    expect(schema.safeParse({ reason: "x".repeat(1001) }).success).toBe(false);
    expect(cancelReasonToApi({ reason: "  Client parti " })).toEqual({ reason: "Client parti" });
  });

  it("puts the backend's reason error on the reason, and nothing else", () => {
    expect(cancelReasonErrorsFromApi({ reason: "Trop long." })).toEqual({ reason: "Trop long." });
    expect(cancelReasonErrorsFromApi({ status: "Déjà terminée." })).toEqual({});
  });
});
