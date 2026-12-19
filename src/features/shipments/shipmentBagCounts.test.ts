import { describe, expect, it } from "vitest";
import {
  bagCountErrorsFromApi,
  bagCountToApi,
  bagsLeftAfter,
  createBagCountSchema,
  mostBagsOf,
  tooManyCountOf,
} from "./shipmentBagCounts";
import { shipmentRecord } from "./shipmentFormTesting";

const fresh = shipmentRecord({ bagCount: 10, testBags: 0, takenBackBags: 0, remainingBags: 10 });
const partlyGround = shipmentRecord({
  bagCount: 30,
  testBags: 1,
  takenBackBags: 0,
  remainingBags: 19,
});

describe("bag count schema", () => {
  const schema = createBagCountSchema({ invalid: "bags", tooMany: "too many" }, 9.5);

  function errorOf(bags: number) {
    return schema.safeParse({ bags }).error?.issues.map((issue) => issue.message);
  }

  it("takes 0, whole or half bags, up to the most bags allowed", () => {
    expect(errorOf(0)).toBeUndefined();
    expect(errorOf(1.5)).toBeUndefined();
    expect(errorOf(9.5)).toBeUndefined();
    expect(errorOf(-0.5)).toEqual(["bags"]);
    expect(errorOf(1.3)).toEqual(["bags"]);
    expect(errorOf(Number.NaN)).toEqual(["bags"]);
    expect(errorOf(10)).toEqual(["too many"]);
  });
});

describe("test bags", () => {
  it("are fewer than the shipment's bags", () => {
    expect([mostBagsOf(fresh, "testBags"), tooManyCountOf(fresh, "testBags")]).toEqual([9.5, 10]);
  });

  it("give the bags left to grind once they are set", () => {
    expect(bagsLeftAfter(fresh, "testBags", 1.5)).toBe(8.5);
    expect(bagsLeftAfter(fresh, "testBags", 0)).toBe(10);
    expect(bagsLeftAfter(fresh, "testBags", 10)).toBeUndefined();
    expect(bagsLeftAfter(fresh, "testBags", Number.NaN)).toBeUndefined();
  });

  it("send the test bags only and show the backend's refusal of either count on them", () => {
    expect(bagCountToApi("testBags", { bags: 1.5 })).toEqual({ test_bags_count: 1.5 });
    expect(bagCountErrorsFromApi("testBags", { bags_count: "In grinding." })).toEqual({
      bags: "In grinding.",
    });
    expect(bagCountErrorsFromApi("testBags", { test_bags_count: "Half bags." })).toEqual({
      bags: "Half bags.",
    });
    expect(bagCountErrorsFromApi("testBags", { detail: "No." })).toEqual({});
  });
});

describe("bags taken back", () => {
  it("are at most the bags not given to grinding yet", () => {
    expect(mostBagsOf(partlyGround, "takenBackBags")).toBe(19);
    expect(tooManyCountOf(partlyGround, "takenBackBags")).toBe(19);
    expect(bagsLeftAfter(partlyGround, "takenBackBags", 10)).toBe(19);
    expect(bagsLeftAfter(partlyGround, "takenBackBags", 19.5)).toBeUndefined();
  });

  it("leave bags to grind when none is ground yet", () => {
    expect(mostBagsOf(fresh, "takenBackBags")).toBe(9.5);
  });

  it("count from the bags already taken back when changed", () => {
    const again = shipmentRecord({
      bagCount: 30,
      testBags: 1,
      takenBackBags: 10,
      remainingBags: 9,
    });

    expect(mostBagsOf(again, "takenBackBags")).toBe(19);
    expect(bagsLeftAfter(again, "takenBackBags", 15)).toBe(14);
  });

  it("send the bags taken back only and show the backend's refusal on them", () => {
    expect(bagCountToApi("takenBackBags", { bags: 10 })).toEqual({ taken_back_bags_count: 10 });
    expect(bagCountErrorsFromApi("takenBackBags", { taken_back_bags_count: "Trop." })).toEqual({
      bags: "Trop.",
    });
    expect(bagCountErrorsFromApi("takenBackBags", { test_bags_count: "No." })).toEqual({});
  });
});
