import type { ApiSchema } from "@/lib/api/client";
import { nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { fromDecimal } from "@/lib/format";
import type { Park } from "@/lib/parks";
import { formatPhone } from "@/lib/phone";
import type { IsoTimestamp } from "@/lib/format";
import { shipmentFromApi } from "@/lib/shipments";
import type { ShipmentRecord } from "@/lib/shipments";
import type { NewShipmentValues, TransportMethodKey } from "./shipments";
import type { InvoicePart } from "./shipmentsApi";
import { FIRST_ARRIVAL, arrivalFromApi } from "./shipmentArrivals";
import type { ShipmentArrival } from "./shipmentArrivals";

export type ShipmentDebt = {
  id: string;
  amount: number;
  arrival: string;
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
  firstBagCount: number;
  firstTakenBackBags: number;
  firstTransportTotal: number;
  firstPaid: number;
  arrivals: readonly ShipmentArrival[];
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
  transportAgency: string;
  driverPhone: string;
  debts: readonly ShipmentDebt[];
  /** Where its first arrival was unloaded. */
  park?: Park;
};

export function shipmentDetailFromApi(shipment: ApiSchema<"Shipment">): ShipmentDetail {
  return {
    ...shipmentFromApi(shipment),
    ...(shipment.park ? { park: shipment.park } : {}),
    cancellation: cancellationFromApi(shipment),
    firstBagCount: shipment.bags_count ?? 0,
    firstTakenBackBags: shipment.taken_back_bags_count ?? 0,
    firstTransportTotal: fromDecimal(shipment.first_transport_total),
    firstPaid: fromDecimal(shipment.first_current_payment),
    arrivals: shipment.arrivals.map(arrivalFromApi),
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
    transportAgency: shipment.transport_agency ?? "",
    driverPhone: formatPhone(shipment.driver_phone ?? ""),
    debts: shipment.debts.map((debt) => ({
      id: String(debt.id),
      amount: fromDecimal(debt.amount),
      arrival: debt.arrival === null ? FIRST_ARRIVAL : String(debt.arrival),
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
  if (shipment.firstTakenBackBags > 0 && shipment.vehicle === undefined) {
    parts.push("taken_back");
  }
  return parts;
}

export function arrivalInvoicePartsOf(arrival: ShipmentArrival): readonly InvoicePart[] {
  return arrival.takenBackBags > 0 && arrival.vehicle === undefined
    ? ["all", "taken_back"]
    : ["all"];
}

export type ArrivalRow = {
  id: string;
  number: number;
  arrivedAt: IsoTimestamp;
  bagCount: number;
  takenBackBags: number;
  transportMethod: TransportMethodKey;
  driverName: string | undefined;
  transportAgency: string;
  driverPhone: string;
  bagFare: number;
  transportTotal: number;
  invoiceParts: readonly InvoicePart[];
  arrival: ShipmentArrival | undefined;
};

export function arrivalRowsOf(shipment: ShipmentDetail): readonly ArrivalRow[] {
  return [
    {
      id: FIRST_ARRIVAL,
      number: 1,
      arrivedAt: shipment.arrivedAt,
      bagCount: shipment.firstBagCount,
      takenBackBags: shipment.firstTakenBackBags,
      transportMethod: shipment.transportMethod,
      driverName: shipment.vehicle?.name,
      transportAgency: shipment.transportAgency,
      driverPhone: shipment.driverPhone,
      bagFare: shipment.bagFare,
      transportTotal: shipment.firstTransportTotal,
      invoiceParts: invoicePartsOf(shipment),
      arrival: undefined,
    },
    ...shipment.arrivals.map((arrival) => ({
      id: arrival.id,
      number: arrival.number,
      arrivedAt: arrival.arrivedAt,
      bagCount: arrival.bagCount,
      takenBackBags: arrival.takenBackBags,
      transportMethod: arrival.transportMethod,
      driverName: arrival.vehicle?.name,
      transportAgency: arrival.transportAgency,
      driverPhone: arrival.driverPhone,
      bagFare: arrival.bagFare,
      transportTotal: arrival.transportTotal,
      invoiceParts: arrivalInvoicePartsOf(arrival),
      arrival,
    })),
  ];
}

export function arrivalNumberOf(shipment: ShipmentDetail, arrivalId: string): number {
  return shipment.arrivals.find((arrival) => arrival.id === arrivalId)?.number ?? 1;
}

export function shipmentFormValues(shipment: ShipmentDetail): NewShipmentValues {
  const arrivedAt = new Date(shipment.arrivedAt);

  return {
    customerName: shipment.customerName,
    phone: shipment.phone,
    arrivalDate: todayAsInputValue(arrivedAt),
    arrivalTime: nowAsTimeValue(arrivedAt),
    bagCount: shipment.firstBagCount === 0 ? Number.NaN : shipment.firstBagCount,
    transportMethod: shipment.transportMethod,
    passengersTransportMethod: shipment.passengersTransportMethod ?? "",
    vehicle: shipment.vehicle?.id ?? "",
    passengersVehicle: shipment.passengersVehicle?.id ?? "",
    taxPerBag: shipment.vehicle === undefined ? Number.NaN : shipment.taxPerBag,
    source: shipment.source,
    transportAgency: shipment.transportAgency,
    driverPhone: shipment.driverPhone,
    bagFare: shipment.firstBagCount === 0 ? Number.NaN : shipment.bagFare,
    passengerCount: shipment.passengerCount,
    passengerFare: shipment.passengerFare,
    unloadingFare: shipment.unloadingFare ?? Number.NaN,
    debt: Number.NaN,
    debtNotes: "",
    mill: shipment.project,
    park: shipment.park ?? "",
    notes: shipment.notes,
    paidFromDailyCash: false,
  };
}
