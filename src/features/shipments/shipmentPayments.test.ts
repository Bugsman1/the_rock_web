import { describe, expect, it } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import { bagsToGrind, isInProgress, shipmentFromApi, stageOf } from "@/lib/shipments";
import {
  arrivalNumberOf,
  arrivalRowsOf,
  invoicePartsOf,
  shipmentDetailFromApi,
  shipmentFormValues,
} from "./shipmentDetail";
import { apiArrival } from "./shipmentFormTesting";
import { createDebtSchema, debtAfter, debtToApi } from "./shipmentPayments";

describe("shipment details and debts", () => {
  const apiShipment: ApiSchema<"Shipment"> = {
    id: 52,
    number: "SHP-00052",
    invoice_number: null,
    invoiced_at: null,
    customer: 4,
    customer_name: "Sidi",
    customer_phone: "+222 46 10 93 25",
    arrival_date: "2026-10-10T08:30:00Z",
    bags_count: 10,
    total_bags_count: 10,
    total_taken_back_bags_count: 0,
    park: "east",
    current_park: "east",
    bag_transport_cost_per_bag: "300.00",
    passengers_count: 1,
    passenger_transport_cost_per_person: "200.00",
    unloading_cost_per_bag: null,
    unloading_total: "0.00",
    current_payment: "2200.00",
    transport_total: "3200.00",
    first_transport_total: "3200.00",
    first_current_payment: "2200.00",
    first_amount_left_to_pay: "1000.00",
    amount_left_to_pay: "1000.00",
    is_fully_paid: false,
    settlement_kind: null,
    debt: "0.00",
    debts: [],
    arrivals: [],
    payments: [
      {
        id: 1,
        amount: "1000.00",
        part: "all",
        arrival: null,
        paid_at: "2026-10-10T08:30:00Z",
        notes: "",
      },
      {
        id: 2,
        amount: "1200.00",
        part: "all",
        arrival: null,
        paid_at: "2026-10-12T10:00:00Z",
        notes: "Deuxième",
      },
    ],
    transport_method: "truck",
    vehicle_name: "",
    passengers_vehicle_name: "",
    taxes_total: "0.00",
    source: "Chami",
    project: 3,
    status: "pending",
    ground_bags: 0,
    remaining_bags: 10,
    refined_bags: 0,
    is_ground: false,
    is_refined: false,
    is_cancelled: false,
    cancelled_at: null,
    cancelled_by_name: "",
    cancellation_reason: "",
    notes: "",
    created_by_name: "med",
    created_at: "2026-10-10T08:30:00Z",
    updated_at: "2026-10-12T10:00:00Z",
  };

  it("is in progress until it is completed or cancelled", () => {
    expect(isInProgress(shipmentFromApi({ ...apiShipment, status: "pending" }))).toBe(true);
    expect(isInProgress(shipmentFromApi({ ...apiShipment, status: "grinding" }))).toBe(true);
    expect(isInProgress(shipmentFromApi({ ...apiShipment, status: "completed" }))).toBe(false);
    expect(isInProgress(shipmentFromApi({ ...apiShipment, status: "cancelled" }))).toBe(false);
  });

  it("counts the test bags among the bags carried, and grinds the rest", () => {
    const record = shipmentFromApi({ ...apiShipment, bags_count: 10, test_bags_count: 1.5 });

    expect([record.bagCount, record.testBags, bagsToGrind(record)]).toEqual([10, 1.5, 8.5]);
    expect(record.transportTotal).toBe(10 * 300 + 200);
    expect(shipmentFromApi({ ...apiShipment, test_bags_count: undefined }).testBags).toBe(0);
  });

  it("does not grind the bags the customer took back, still counted among the bags carried", () => {
    const record = shipmentFromApi({
      ...apiShipment,
      bags_count: 10,
      test_bags_count: 1,
      taken_back_bags_count: 2.5,
      total_taken_back_bags_count: 2.5,
    });

    expect([record.bagCount, record.takenBackBags, bagsToGrind(record)]).toEqual([10, 2.5, 6.5]);
    expect(record.transportTotal).toBe(10 * 300 + 200);
    expect(shipmentFromApi(apiShipment).takenBackBags).toBe(0);
  });

  it("shows a shipment as refining once all its bags are ground, until the backend completes it", () => {
    expect(stageOf("pending", false)).toBe("pending");
    expect(stageOf("grinding", false)).toBe("grinding");
    expect(stageOf("grinding", true)).toBe("refining");
    expect(stageOf("completed", true)).toBe("completed");
    expect(stageOf("cancelled", false)).toBe("cancelled");
    expect(shipmentFromApi({ ...apiShipment, status: "cancelled" }).stage).toBe("cancelled");
    expect(shipmentFromApi({ ...apiShipment, status: "grinding", is_ground: true }).stage).toBe(
      "refining",
    );
    expect(shipmentFromApi({ ...apiShipment, status: "lost" }).status).toBe("pending");
  });

  it("adds a debt of its own to the shipment, with its reason", () => {
    const debtSchema = createDebtSchema({ amountInvalid: "amount" });

    expect(debtSchema.safeParse({ arrival: "", amount: 0, notes: "" }).success).toBe(false);
    expect(debtAfter(350, 150.5)).toBe(500.5);
    expect(debtAfter(350, Number.NaN)).toBe(350);
    expect(debtToApi("52", { arrival: "", amount: 150, notes: " Avance " })).toEqual({
      shipment: 52,
      arrival: null,
      amount: "150",
      description: "Avance",
    });
    expect(debtToApi("52", { arrival: "7", amount: 150, notes: "" }).arrival).toBe(7);
  });

  it("reads a shipment with its fares and the backend's totals", () => {
    const detail = shipmentDetailFromApi(apiShipment);

    expect(detail).toMatchObject({
      id: "52",
      transportTotal: 3200,
      paid: 2200,
      amountLeft: 1000,
      fullyPaid: false,
      debt: 0,
      bagFare: 300,
      passengerCount: 1,
      passengerFare: 200,
      transportMethod: "truck",
    });
  });

  it("reads the unloading apart from the transport, and leaves it empty when there is none", () => {
    const unloaded = shipmentDetailFromApi({
      ...apiShipment,
      unloading_cost_per_bag: "40.00",
      unloading_total: "400.00",
    });

    expect(unloaded).toMatchObject({
      unloadingFare: 40,
      unloadingTotal: 400,
      transportTotal: 3200,
    });
    expect(unloaded.amountLeft).toBe(1000);
    expect(shipmentFormValues(unloaded).unloadingFare).toBe(40);
    expect(shipmentDetailFromApi(apiShipment).unloadingFare).toBeUndefined();
    expect(shipmentFormValues(shipmentDetailFromApi(apiShipment)).unloadingFare).toBeNaN();
  });

  it("reads the passengers' own vehicle, and none when they travel with the bags", () => {
    const apart = shipmentDetailFromApi({ ...apiShipment, passengers_transport_method: "hilux" });

    expect(apart.passengersTransportMethod).toBe("hilux");
    expect(shipmentFormValues(apart).passengersTransportMethod).toBe("hilux");
    expect(
      shipmentDetailFromApi({ ...apiShipment, passengers_transport_method: "" })
        .passengersTransportMethod,
    ).toBeUndefined();
    expect(shipmentFormValues(shipmentDetailFromApi(apiShipment)).passengersTransportMethod).toBe(
      "",
    );
  });

  it("offers the invoice of the bags taken back when a driver outside the mill carried them", () => {
    const takenBack = { ...apiShipment, taken_back_bags_count: 3 };

    expect(invoicePartsOf(shipmentDetailFromApi(apiShipment))).toEqual(["all"]);
    expect(invoicePartsOf(shipmentDetailFromApi(takenBack))).toEqual(["all", "taken_back"]);
    expect(
      invoicePartsOf(shipmentDetailFromApi({ ...takenBack, passengers_transport_method: "hilux" })),
    ).toEqual(["all", "bags", "passengers", "taken_back"]);
    expect(
      invoicePartsOf(shipmentDetailFromApi({ ...takenBack, vehicle: 7, vehicle_name: "Truck" })),
    ).toEqual(["all"]);
  });

  it("lists the shipment's first arrival with its later ones, each with its own transport", () => {
    const shipment = shipmentDetailFromApi({
      ...apiShipment,
      total_bags_count: 14,
      first_transport_total: "3200.00",
      transport_total: "5200.00",
      arrivals: [apiArrival({ taken_back_bags_count: 1 })],
      debts: [
        {
          id: 3,
          amount: "100.00",
          arrival: 7,
          incurred_at: "2026-10-12T09:00:00Z",
          description: "",
        },
      ],
    });

    expect(
      arrivalRowsOf(shipment).map(({ id, number, bagCount, transportTotal, invoiceParts }) => ({
        id,
        number,
        bagCount,
        transportTotal,
        invoiceParts,
      })),
    ).toEqual([
      { id: "", number: 1, bagCount: 10, transportTotal: 3200, invoiceParts: ["all"] },
      {
        id: "7",
        number: 2,
        bagCount: 4,
        transportTotal: 2000,
        invoiceParts: ["all", "taken_back"],
      },
    ]);
    expect(shipment.bagCount).toBe(14);
    expect(shipmentFormValues(shipment).bagCount).toBe(10);
    expect(arrivalNumberOf(shipment, shipment.debts[0]?.arrival ?? "")).toBe(2);
    expect(arrivalNumberOf(shipment, "")).toBe(1);
  });

  it("fills the edit form from the shipment", () => {
    expect(shipmentFormValues(shipmentDetailFromApi(apiShipment))).toMatchObject({
      customerName: "Sidi",
      arrivalDate: "2026-10-10",
      arrivalTime: "08:30",
      bagCount: 10,
      bagFare: 300,
      mill: "3",
    });
  });
});
