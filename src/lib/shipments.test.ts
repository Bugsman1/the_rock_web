import { describe, expect, it } from "vitest";
import { driversLeftOf } from "./shipments";

const shipment = {
  passengers_transport_method: "hilux" as const,
  bags_count: 10,
  bag_transport_cost_per_bag: "300.00",
  passengers_count: 2,
  passenger_transport_cost_per_person: "200.00",
  payments: [],
};

const payment = (id: number, amount: string, part: "all" | "bags" | "passengers") => ({
  id,
  amount,
  part,
  arrival: null,
  paid_at: "2026-12-18T09:00:00Z",
  notes: "",
});

describe("driversLeftOf", () => {
  it("gives what is left for each driver when the passengers travel apart", () => {
    expect(driversLeftOf(shipment)).toEqual({ bags: 3000, passengers: 400 });
    expect(
      driversLeftOf({
        ...shipment,
        payments: [payment(1, "1000.00", "bags"), payment(2, "400.00", "passengers")],
      }),
    ).toEqual({ bags: 2000, passengers: 0 });
  });

  it("has no drivers apart when the passengers came with the bags", () => {
    expect(driversLeftOf({ ...shipment, passengers_transport_method: "" })).toBeUndefined();
    expect(driversLeftOf({ ...shipment, passengers_transport_method: undefined })).toBeUndefined();
  });

  it("leaves nothing to pay a driver for what the mill's own vehicles carry", () => {
    expect(driversLeftOf({ ...shipment, vehicle: 4 })).toEqual({ bags: 0, passengers: 400 });
    expect(driversLeftOf({ ...shipment, passengers_vehicle: 5 })).toEqual({
      bags: 3000,
      passengers: 0,
    });
  });

  it("counts no bags' transport while the bags have not arrived", () => {
    expect(
      driversLeftOf({ ...shipment, bags_count: undefined, bag_transport_cost_per_bag: undefined }),
    ).toEqual({ bags: 0, passengers: 400 });
  });
});
