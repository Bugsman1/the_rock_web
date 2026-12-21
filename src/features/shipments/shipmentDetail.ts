import type { ApiSchema } from "@/lib/api/client";
import { nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { fromDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { shipmentFromApi } from "@/lib/shipments";
import type { ShipmentRecord } from "@/lib/shipments";
import type { NewShipmentValues, TransportMethodKey } from "./shipments";
import type { InvoicePart } from "./shipmentsApi";

export type ShipmentDebt = {
  id: string;
  amount: number;
  incurredAt: IsoTimestamp;
  description: string;
};

export type Cancellation = {
  cancelledAt: IsoTimestamp;
  byName: string;
  reason: string;
};

function cancellationFromApi(shipment: ApiSchema<"Shipment">): Cancellation | undefined {
  return shipment.cancelled_at === null
    ? undefined
    : {
        cancelledAt: shipment.cancelled_at,
        byName: shipment.cancelled_by_name,
        reason: shipment.cancellation_reason,
      };
}

type ShipmentVehicle = { id: string; name: string };

function vehicleOf(id: number | null | undefined, name: string): ShipmentVehicle | undefined {
  return id === null || id === undefined ? undefined : { id: String(id), name };
}

export type ShipmentDetail = ShipmentRecord & {
  cancellation: Cancellation | undefined;
  bagFare: number;
  passengersTransportMethod: TransportMethodKey | undefined;
  passengerCount: number;
  passengerFare: number;
  unloadingFare: number | undefined;
  unloadingTotal: number;
  vehicle: ShipmentVehicle | undefined;
  passengersVehicle: ShipmentVehicle | undefined;
  taxPerBag: number;
  taxesTotal: number;
  debts: readonly ShipmentDebt[];
};

export function shipmentDetailFromApi(shipment: ApiSchema<"Shipment">): ShipmentDetail {
  return {
    ...shipmentFromApi(shipment),
    cancellation: cancellationFromApi(shipment),
    bagFare: fromDecimal(shipment.bag_transport_cost_per_bag ?? "0"),
    passengersTransportMethod:
      shipment.passengers_transport_method === "" ||
      shipment.passengers_transport_method === undefined
        ? undefined
        : shipment.passengers_transport_method,
    passengerCount: shipment.passengers_count ?? 0,
    passengerFare: fromDecimal(shipment.passenger_transport_cost_per_person ?? "0"),
    unloadingFare:
      shipment.unloading_cost_per_bag === null || shipment.unloading_cost_per_bag === undefined
        ? undefined
        : fromDecimal(shipment.unloading_cost_per_bag),
    unloadingTotal: fromDecimal(shipment.unloading_total),
    vehicle: vehicleOf(shipment.vehicle, shipment.vehicle_name),
    passengersVehicle: vehicleOf(shipment.passengers_vehicle, shipment.passengers_vehicle_name),
    taxPerBag: fromDecimal(shipment.tax_per_bag ?? "0"),
    taxesTotal: fromDecimal(shipment.taxes_total),
    debts: shipment.debts.map((debt) => ({
      id: String(debt.id),
      amount: fromDecimal(debt.amount),
      incurredAt: debt.incurred_at,
      description: debt.description,
    })),
  };
}

export function invoicePartsOf(shipment: ShipmentDetail): readonly InvoicePart[] {
  const parts: InvoicePart[] = ["all"];
  if (shipment.passengersTransportMethod !== undefined) {
    parts.push("bags", "passengers");
  }
  if (shipment.takenBackBags > 0 && shipment.vehicle === undefined) {
    parts.push("taken_back");
  }
  return parts;
}

export function shipmentFormValues(shipment: ShipmentDetail): NewShipmentValues {
  const arrivedAt = new Date(shipment.arrivedAt);

  return {
    customerName: shipment.customerName,
    phone: shipment.phone,
    arrivalDate: todayAsInputValue(arrivedAt),
    arrivalTime: nowAsTimeValue(arrivedAt),
    bagCount: shipment.bagCount === 0 ? Number.NaN : shipment.bagCount,
    transportMethod: shipment.transportMethod,
    passengersTransportMethod: shipment.passengersTransportMethod ?? "",
    vehicle: shipment.vehicle?.id ?? "",
    passengersVehicle: shipment.passengersVehicle?.id ?? "",
    taxPerBag: shipment.vehicle === undefined ? Number.NaN : shipment.taxPerBag,
    source: shipment.source,
    bagFare: shipment.bagCount === 0 ? Number.NaN : shipment.bagFare,
    passengerCount: shipment.passengerCount,
    passengerFare: shipment.passengerFare,
    unloadingFare: shipment.unloadingFare ?? Number.NaN,
    debt: Number.NaN,
    debtNotes: "",
    mill: shipment.project,
    notes: shipment.notes,
    paidFromDailyCash: false,
  };
}
