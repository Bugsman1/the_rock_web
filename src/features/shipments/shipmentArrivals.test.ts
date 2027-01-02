import { describe, expect, it } from "vitest";
import {
  arrivalErrorsFromApi,
  arrivalFormValues,
  arrivalFromApi,
  arrivalToApi,
  createArrivalSchema,
} from "./shipmentArrivals";
import type { ArrivalValues } from "./shipmentArrivals";
import { apiArrival } from "./shipmentFormTesting";

const schema = createArrivalSchema(
  {
    required: "required",
    bagCountInvalid: "bags",
    amountInvalid: "amount",
    passengerCountInvalid: "passengers",
    passengerFareRequired: "fare required",
    totalBelowPaid: "below paid",
    taxAboveFare: "tax above fare",
    phoneInvalid: "phone",
  },
  1000,
);

const hilux: ArrivalValues = {
  bagCount: 4,
  transportMethod: "hilux",
  vehicle: "",
  taxPerBag: Number.NaN,
  bagFare: 500,
  passengerCount: Number.NaN,
  passengerFare: Number.NaN,
  unloadingFare: Number.NaN,
  transportAgency: " Nord Express ",
  driverPhone: "36 52 07 14",
  notes: " Deuxième voyage ",
  park: "",
};

function errorsOf(values: Partial<ArrivalValues>) {
  return schema.safeParse({ ...hilux, ...values }).error?.issues.map((issue) => issue.message);
}

describe("shipment arrivals", () => {
  it("numbers the later arrivals after the shipment's first one and reads their transport", () => {
    expect(arrivalFromApi(apiArrival(), 0)).toMatchObject({
      id: "7",
      number: 2,
      bagCount: 4,
      transportMethod: "hilux",
      vehicle: undefined,
      bagFare: 500,
      transportTotal: 2000,
      paid: 0,
    });
    expect(
      arrivalFromApi(
        apiArrival({ vehicle: 3, vehicle_name: "Hilux 2", taken_back_bags_count: 1 }),
        1,
      ),
    ).toMatchObject({ number: 3, vehicle: { id: "3", name: "Hilux 2" }, takenBackBags: 1 });
  });

  it("takes whole or half bags with their own price, never below what was paid", () => {
    expect(errorsOf({})).toBeUndefined();
    expect(errorsOf({ bagCount: 0, bagFare: 5000 })).toEqual(["below paid"]);
    expect(errorsOf({ bagCount: 2.3 })).toEqual(["bags"]);
    expect(errorsOf({ driverPhone: "12 34" })).toEqual(["phone"]);
    expect(errorsOf({ transportAgency: "", driverPhone: "" })).toBeUndefined();
    expect(errorsOf({ bagFare: Number.NaN })).toEqual(["required", "below paid"]);
    expect(errorsOf({ bagFare: 200 })).toEqual(["below paid"]);
    expect(errorsOf({ passengerCount: 2 })).toEqual(["fare required"]);
    expect(errorsOf({ vehicle: "3", taxPerBag: 600 })).toEqual(["tax above fare"]);
  });

  it("takes an arrival of passengers only, with no bags and no bag price", () => {
    const passengersOnly = {
      bagCount: Number.NaN,
      bagFare: Number.NaN,
      passengerCount: 2,
      passengerFare: 600,
    };

    expect(errorsOf(passengersOnly)).toBeUndefined();
    expect(arrivalToApi({ ...hilux, ...passengersOnly })).toMatchObject({
      bags_count: 0,
      bag_transport_cost_per_bag: "0",
      passengers_count: 2,
    });
  });

  it("sends the arrival's own transport, with a tax only on the mill's vehicle", () => {
    expect(arrivalToApi(hilux)).toEqual({
      bags_count: 4,
      transport_method: "hilux",
      vehicle: null,
      tax_per_bag: "0",
      bag_transport_cost_per_bag: "500",
      passengers_count: 0,
      passenger_transport_cost_per_person: "0",
      unloading_cost_per_bag: null,
      transport_agency: "Nord Express",
      driver_phone: "+22236520714",
      notes: "Deuxième voyage",
    });
    expect(arrivalToApi({ ...hilux, vehicle: "3", taxPerBag: 50 })).toMatchObject({
      vehicle: 3,
      tax_per_bag: "50",
    });
  });

  it("sends and reads the arrival's own unloading price, empty when it has none", () => {
    expect(arrivalToApi({ ...hilux, unloadingFare: 0 }).unloading_cost_per_bag).toBe("0");
    expect(errorsOf({ unloadingFare: -1 })).toEqual(["amount"]);
    expect(
      arrivalFormValues(arrivalFromApi(apiArrival({ unloading_cost_per_bag: "70.00" }), 0))
        .unloadingFare,
    ).toBe(70);
    expect(arrivalFormValues(arrivalFromApi(apiArrival(), 0)).unloadingFare).toBeNaN();
  });

  it("fills the form from an arrival, and leaves it empty for a new one", () => {
    expect(arrivalFormValues(arrivalFromApi(apiArrival({ notes: "Hilux" }), 0))).toMatchObject({
      bagCount: 4,
      bagFare: 500,
      vehicle: "",
      notes: "Hilux",
    });
    expect(arrivalFormValues(undefined).bagCount).toBeNaN();
  });

  it("shows the backend's refusals on the fields they name", () => {
    expect(
      arrivalErrorsFromApi({
        arrival_date: "Today only.",
        vehicle: "Paid already.",
        bag_transport_cost_per_bag: "Below paid.",
      }),
    ).toEqual({ bagCount: "Today only.", vehicle: "Paid already.", bagFare: "Below paid." });
  });
});
