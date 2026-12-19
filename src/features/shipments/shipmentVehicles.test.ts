import { describe, expect, it } from "vitest";
import { filledShipmentValues } from "./shipmentFormTesting";
import { createNewShipmentSchema, shipmentErrorsFromApi, shipmentToApi } from "./shipments";
import { vehicleChoiceFromApi, withCurrentVehicles } from "./shipmentVehicles";

const target = { customerId: "7", arrivedAt: "2026-10-10T08:30:00.000Z" };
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

function issues(values: object) {
  return (schema.safeParse({ ...filledShipmentValues, ...values }).error?.issues ?? []).map(
    (issue) => [issue.path.join("."), issue.message],
  );
}

describe("shipment vehicles", () => {
  it("reads a vehicle the shipment can name, with its plate", () => {
    expect(vehicleChoiceFromApi({ id: 4, name: "Camion", plate_number: "1234 AB 00" })).toEqual({
      id: "4",
      name: "Camion",
      plateNumber: "1234 AB 00",
    });
  });

  it("keeps a shipment's own vehicle among the choices once it is no longer offered", () => {
    const choices = [{ id: "4", name: "Camion", plateNumber: "1234 AB 00" }];

    expect(withCurrentVehicles(choices, [undefined, undefined])).toEqual(choices);
    expect(withCurrentVehicles(choices, [{ id: "4", name: "Camion" }])).toEqual(choices);
    expect(
      withCurrentVehicles(choices, [
        { id: "9", name: "Ancien" },
        { id: "9", name: "Ancien" },
      ]),
    ).toEqual([...choices, { id: "9", name: "Ancien", plateNumber: "" }]);
  });

  it("sends the mill's vehicle and its tax per bag, and none for an outside driver", () => {
    expect(
      shipmentToApi({ ...filledShipmentValues, vehicle: "4", taxPerBag: 50 }, target),
    ).toMatchObject({ vehicle: 4, passengers_vehicle: null, tax_per_bag: "50" });
    expect(
      shipmentToApi({ ...filledShipmentValues, vehicle: "", taxPerBag: 50 }, target),
    ).toMatchObject({ vehicle: null, tax_per_bag: "0" });
  });

  it("sends the passengers' vehicle only when they travel apart", () => {
    const apart = { ...filledShipmentValues, passengersVehicle: "5" };

    expect(shipmentToApi({ ...apart, passengersTransportMethod: "truck" }, target)).toMatchObject({
      passengers_vehicle: 5,
    });
    expect(shipmentToApi(apart, target)).toMatchObject({ passengers_vehicle: null });
  });

  it("takes a tax per bag of zero or more, never above the fare per bag", () => {
    expect(issues({ vehicle: "4", taxPerBag: Number.NaN })).toEqual([]);
    expect(issues({ vehicle: "4", taxPerBag: 200 })).toEqual([]);
    expect(issues({ vehicle: "4", taxPerBag: 201 })).toEqual([["taxPerBag", "tax above fare"]]);
    expect(issues({ vehicle: "4", taxPerBag: -1 })).toEqual([["taxPerBag", "amount"]]);
    expect(issues({ vehicle: "", taxPerBag: 500 })).toEqual([]);
  });

  it("shows the backend's refusals on the vehicles and the tax", () => {
    expect(
      shipmentErrorsFromApi({
        vehicle: "Inconnu.",
        passengers_vehicle: "Pas ensemble.",
        tax_per_bag: "Trop.",
      }),
    ).toEqual({ vehicle: "Inconnu.", passengersVehicle: "Pas ensemble.", taxPerBag: "Trop." });
  });
});
