import { describe, expect, it } from "vitest";
import { filledShipmentValues } from "./shipmentFormTesting";
import {
  bagsCost,
  isShipmentField,
  passengersCost,
  shipmentErrorsFromApi,
  shipmentToApi,
  firstPaymentToApi,
  driversTransportTotal,
  transportTotal,
  createNewShipmentSchema,
} from "./shipments";

describe("transport cost", () => {
  describe("bagsCost", () => {
    it("charges the fare for every bag", () => {
      expect(bagsCost(10, 200)).toBe(2000);
    });

    it("is zero without a fare", () => {
      expect(bagsCost(10, 0)).toBe(0);
    });
  });

  describe("passengersCost", () => {
    it("charges the fare for every passenger", () => {
      expect(passengersCost(3, 500)).toBe(1500);
    });

    it("is zero without passengers", () => {
      expect(passengersCost(0, 500)).toBe(0);
    });
  });

  describe("transportTotal", () => {
    it("adds the bags and the passengers", () => {
      expect(
        transportTotal({ bagCount: 10, bagFare: 200, passengerCount: 2, passengerFare: 300 }),
      ).toBe(2600);
    });

    it("treats an empty or negative amount as zero while typing", () => {
      expect(
        transportTotal({
          bagCount: Number.NaN,
          bagFare: 200,
          passengerCount: 2,
          passengerFare: -5,
        }),
      ).toBe(0);
      expect(
        transportTotal({
          bagCount: 4,
          bagFare: 100,
          passengerCount: Number.NaN,
          passengerFare: 50,
        }),
      ).toBe(400);
    });
  });
});

describe("backend form", () => {
  const values = filledShipmentValues;

  describe("firstPaymentToApi", () => {
    it("pays the whole transport only when it is paid by the daily cash", () => {
      expect(firstPaymentToApi(values)).toEqual({});
      expect(firstPaymentToApi({ ...values, paidFromDailyCash: true })).toEqual({
        current_payment: "3301",
        pay_from_daily_cash: true,
      });
      expect(
        firstPaymentToApi({
          ...values,
          paidFromDailyCash: true,
          bagFare: 0,
          passengerCount: Number.NaN,
        }),
      ).toEqual({});
    });

    it("pays only the drivers outside the mill", () => {
      expect(
        firstPaymentToApi({
          ...values,
          paidFromDailyCash: true,
          vehicle: "4",
          passengersTransportMethod: "other",
        }),
      ).toEqual({ current_payment: "101", pay_from_daily_cash: true });
      expect(firstPaymentToApi({ ...values, paidFromDailyCash: true, vehicle: "4" })).toEqual({});
    });
  });

  describe("driversTransportTotal", () => {
    it("leaves out what the mill's own vehicles carry", () => {
      expect(driversTransportTotal(values)).toBe(3301);
      expect(driversTransportTotal({ ...values, vehicle: "4" })).toBe(0);
      expect(
        driversTransportTotal({ ...values, vehicle: "4", passengersTransportMethod: "other" }),
      ).toBe(101);
      expect(
        driversTransportTotal({
          ...values,
          passengersTransportMethod: "other",
          passengersVehicle: "5",
        }),
      ).toBe(3200);
    });
  });

  describe("shipmentToApi", () => {
    it("sends the fares as typed, the ids as numbers and trimmed texts, and no status or payment", () => {
      expect(
        shipmentToApi(values, { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" }),
      ).toEqual({
        customer: 7,
        arrival_date: "2026-10-10T08:30:00.000Z",
        bags_count: 16,
        bag_transport_cost_per_bag: "200",
        passengers_count: 2,
        passenger_transport_cost_per_person: "50.5",
        unloading_cost_per_bag: "40",
        transport_method: "hilux",
        passengers_transport_method: "",
        vehicle: null,
        passengers_vehicle: null,
        tax_per_bag: "0",
        source: "Chami",
        transport_agency: "",
        driver_phone: "",
        project: 3,
        notes: "Sacs mouillés",
      });
    });

    it("sends the optional agency trimmed and the driver's phone in its stored form", () => {
      expect(
        shipmentToApi(
          { ...values, transportAgency: " Sahel Transport ", driverPhone: "22 41 18 30" },
          { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" },
        ),
      ).toMatchObject({ transport_agency: "Sahel Transport", driver_phone: "+22222411830" });
    });

    it("sends the passengers' own vehicle when they travel apart", () => {
      expect(
        shipmentToApi(
          { ...values, passengersTransportMethod: "truck" },
          { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" },
        ),
      ).toMatchObject({ transport_method: "hilux", passengers_transport_method: "truck" });
    });
  });

  describe("shipment form", () => {
    const schema = createNewShipmentSchema({
      required: "required",
      bagCountInvalid: "bags",
      phoneInvalid: "phone",
      dateInvalid: "date",
      timeInvalid: "time",
      amountInvalid: "amount",
      passengerCountInvalid: "passengers",
      passengerFareRequired: "fare required",
      totalBelowPaid: "below paid",
      bagsBelowTest: "below test",
      taxAboveFare: "tax above fare",
    });

    it("takes whole or half bags, or none until they arrive, never another fraction", () => {
      const bagIssues = (bagCount: number) =>
        (schema.safeParse({ ...values, bagCount }).error?.issues ?? []).map(
          (issue) => issue.message,
        );

      expect(bagIssues(12.5)).toEqual([]);
      expect(bagIssues(0.5)).toEqual([]);
      expect(bagIssues(12.3)).toEqual(["bags"]);
      expect(bagIssues(0)).toEqual([]);
      expect(bagIssues(-1)).toEqual(["bags"]);
    });

    it("takes an optional agency and an optional driver's phone, refused when it is not a phone", () => {
      const issues = (driverPhone: string) =>
        (schema.safeParse({ ...values, driverPhone }).error?.issues ?? []).map(
          (issue) => issue.message,
        );

      expect(issues("")).toEqual([]);
      expect(issues("+222 36 52 07 14")).toEqual([]);
      expect(issues("12 34")).toEqual(["phone"]);
    });

    it("takes a shipment whose bags have not arrived, sent as zero bags at no fare", () => {
      const noBags = { ...values, bagCount: Number.NaN, bagFare: Number.NaN };

      expect(schema.safeParse(noBags).success).toBe(true);
      expect(
        shipmentToApi(noBags, { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" }),
      ).toMatchObject({ bags_count: 0, bag_transport_cost_per_bag: "0" });
      expect(
        (schema.safeParse({ ...values, bagFare: Number.NaN }).error?.issues ?? []).map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      ).toEqual([["bagFare", "required"]]);
    });

    it("takes a shipment with no passengers and sends them as zero", () => {
      const noPassengers = { ...values, passengerCount: Number.NaN, passengerFare: Number.NaN };

      expect(schema.safeParse(noPassengers).success).toBe(true);
      expect(
        shipmentToApi(noPassengers, { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" }),
      ).toMatchObject({ passengers_count: 0, passenger_transport_cost_per_person: "0" });
    });

    it("takes an optional unloading cost of zero or more, sent empty as null", () => {
      const unloadingIssues = (unloadingFare: number) =>
        (schema.safeParse({ ...values, unloadingFare }).error?.issues ?? []).map((issue) => [
          issue.path.join("."),
          issue.message,
        ]);

      expect(unloadingIssues(Number.NaN)).toEqual([]);
      expect(unloadingIssues(0)).toEqual([]);
      expect(unloadingIssues(-1)).toEqual([["unloadingFare", "amount"]]);
      expect(
        shipmentToApi(
          { ...values, unloadingFare: Number.NaN },
          { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" },
        ).unloading_cost_per_bag,
      ).toBeNull();
      expect(shipmentErrorsFromApi({ unloading_cost_per_bag: "Invalide" })).toEqual({
        unloadingFare: "Invalide",
      });
    });

    it("needs the fare per passenger as soon as the shipment has passengers", () => {
      const fareIssues = (passengerCount: number, passengerFare: number) =>
        (schema.safeParse({ ...values, passengerCount, passengerFare }).error?.issues ?? []).map(
          (issue) => [issue.path.join("."), issue.message],
        );

      expect(fareIssues(3, Number.NaN)).toEqual([["passengerFare", "fare required"]]);
      expect(fareIssues(3, 0)).toEqual([["passengerFare", "fare required"]]);
      expect(fareIssues(3, 500)).toEqual([]);
      expect(fareIssues(0, Number.NaN)).toEqual([]);
    });

    it("takes a debt of zero or more, apart from the transport, never sent with the shipment", () => {
      expect(
        (schema.safeParse({ ...values, debt: -1 }).error?.issues ?? []).map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      ).toEqual([["debt", "amount"]]);
      expect(schema.safeParse({ ...values, debt: 50000 }).success).toBe(true);
      expect(
        shipmentToApi(values, { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" }),
      ).not.toHaveProperty("debt");
    });

    it("keeps the transport total at or above what was already paid", () => {
      const editSchema = createNewShipmentSchema(
        {
          required: "required",
          bagCountInvalid: "bags",
          phoneInvalid: "phone",
          dateInvalid: "date",
          timeInvalid: "time",
          amountInvalid: "amount",
          passengerCountInvalid: "passengers",
          passengerFareRequired: "fare required",
          totalBelowPaid: "below paid",
          bagsBelowTest: "below test",
          taxAboveFare: "tax above fare",
        },
        3000,
      );
      const edited = values;

      expect(editSchema.safeParse(edited).success).toBe(true);
      expect(
        editSchema
          .safeParse({ ...edited, bagCount: 10 })
          .error?.issues.map((issue) => [issue.path.join("."), issue.message]),
      ).toEqual([["bagFare", "below paid"]]);
    });

    it("takes the bag count with its test bags, and sends the bags left to grind", () => {
      const messages = {
        required: "required",
        bagCountInvalid: "bags",
        phoneInvalid: "phone",
        dateInvalid: "date",
        timeInvalid: "time",
        amountInvalid: "amount",
        passengerCountInvalid: "passengers",
        passengerFareRequired: "fare required",
        totalBelowPaid: "below paid",
        bagsBelowTest: "below test",
        taxAboveFare: "tax above fare",
      };
      const edited = { ...values, bagCount: 20 };
      const issues = (bagCount: number) =>
        createNewShipmentSchema(messages, 0, 10)
          .safeParse({ ...edited, bagCount })
          .error?.issues.map((issue) => [issue.path.join("."), issue.message]);

      expect(issues(20)).toBeUndefined();
      expect(issues(10)).toEqual([["bagCount", "below test"]]);
      expect(
        shipmentToApi(edited, { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" }),
      ).toMatchObject({ bags_count: 20, bag_transport_cost_per_bag: "200" });
    });
  });

  describe("shipmentErrorsFromApi", () => {
    it("puts the backend errors on our fields", () => {
      expect(
        shipmentErrorsFromApi({
          bags_count: "Trop petit.",
          project: "Projet inconnu.",
          number: "x",
        }),
      ).toEqual({ bagCount: "Trop petit.", mill: "Projet inconnu." });
    });
  });

  describe("isShipmentField", () => {
    it("knows the form fields only", () => {
      expect(isShipmentField("arrivalTime")).toBe(true);
      expect(isShipmentField("shipmentNumber")).toBe(false);
    });
  });
});
