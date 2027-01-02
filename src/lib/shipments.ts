import type { ApiSchema } from "./api/client";
import { fromDecimal, roundMoney } from "./format";
import type { IsoTimestamp } from "./format";
import type { Park } from "./parks";
import { formatPhone } from "./phone";
import type { ProjectId } from "./projects";

const shipmentStatusKeys = ["pending", "grinding", "refining", "completed", "cancelled"] as const;

export type ShipmentStatusKey = (typeof shipmentStatusKeys)[number];

function statusOf(value: string): ShipmentStatusKey {
  return shipmentStatusKeys.find((key) => key === value) ?? "pending";
}

export const shipmentStages = [
  "pending",
  "grinding",
  "refining",
  "completed",
  "cancelled",
] as const;

export type ShipmentStage = (typeof shipmentStages)[number];

export function stageOf(status: ShipmentStatusKey, allBagsGround: boolean): ShipmentStage {
  if (status !== "grinding") {
    return status;
  }

  return allBagsGround ? "refining" : status;
}

export type ShipmentRecord = {
  id: string;
  shipmentNumber: string;
  customerId: string;
  customerName: string;
  phone: string;
  arrivedAt: IsoTimestamp;
  bagCount: number;
  testBags: number;
  takenBackBags: number;
  remainingBags: number;
  project: ProjectId;
  status: ShipmentStatusKey;
  stage: ShipmentStage;
  source: string;
  transportMethod: ApiSchema<"TransportMethodEnum">;
  notes: string;
  transportTotal: number;
  paid: number;
  amountLeft: number;
  firstAmountLeft: number;
  laterArrivalsLeft: readonly ArrivalLeft[];
  fullyPaid: boolean;
  debt: number;
  partiallySettled: boolean;
  driversLeft: DriversLeft | undefined;
  /** Where its bags are now; absent outside a project with unloading parks. */
  currentPark?: Park;
};

export type ArrivalLeft = {
  id: string;
  number: number;
  amountLeft: number;
};

export type PaymentPart = ApiSchema<"PartEnum">;

export type DriverPart = Exclude<PaymentPart, "all">;

export type DriversLeft = Record<DriverPart, number>;

type DriverCosts = Pick<
  ApiSchema<"Shipment">,
  | "passengers_transport_method"
  | "vehicle"
  | "passengers_vehicle"
  | "bags_count"
  | "bag_transport_cost_per_bag"
  | "passengers_count"
  | "passenger_transport_cost_per_person"
  | "payments"
>;

function paidFor(shipment: DriverCosts, part: DriverPart): number {
  return shipment.payments
    .filter((payment) => payment.arrival === null && payment.part === part)
    .reduce((total, payment) => total + fromDecimal(payment.amount), 0);
}

export function driversLeftOf(shipment: DriverCosts): DriversLeft | undefined {
  if (!shipment.passengers_transport_method) {
    return undefined;
  }

  const bagsCost = shipment.vehicle
    ? 0
    : (shipment.bags_count ?? 0) * fromDecimal(shipment.bag_transport_cost_per_bag ?? "0");
  const passengersCost = shipment.passengers_vehicle
    ? 0
    : (shipment.passengers_count ?? 0) *
      fromDecimal(shipment.passenger_transport_cost_per_person ?? "0");

  return {
    bags: roundMoney(Math.max(bagsCost - paidFor(shipment, "bags"), 0)),
    passengers: roundMoney(Math.max(passengersCost - paidFor(shipment, "passengers"), 0)),
  };
}

function laterArrivalsLeftOf(shipment: ApiSchema<"Shipment">): readonly ArrivalLeft[] {
  return shipment.arrivals.map((arrival, index) => ({
    id: String(arrival.id),
    number: index + 2,
    amountLeft: fromDecimal(arrival.amount_left_to_pay),
  }));
}

export function bagsToGrind(record: ShipmentRecord): number {
  return record.bagCount - record.testBags - record.takenBackBags;
}

export function isInProgress(record: ShipmentRecord): boolean {
  return record.status !== "completed" && record.status !== "cancelled";
}

export function shipmentFromApi(shipment: ApiSchema<"Shipment">): ShipmentRecord {
  return {
    id: String(shipment.id),
    shipmentNumber: shipment.number,
    customerId: String(shipment.customer),
    customerName: shipment.customer_name,
    phone: formatPhone(shipment.customer_phone),
    arrivedAt: shipment.arrival_date,
    bagCount: shipment.total_bags_count,
    testBags: shipment.test_bags_count ?? 0,
    takenBackBags: shipment.total_taken_back_bags_count,
    remainingBags: shipment.remaining_bags,
    project: String(shipment.project),
    status: statusOf(shipment.status),
    stage: stageOf(statusOf(shipment.status), shipment.is_ground),
    source: shipment.source,
    transportMethod: shipment.transport_method,
    notes: shipment.notes ?? "",
    transportTotal: fromDecimal(shipment.transport_total),
    paid: fromDecimal(shipment.current_payment ?? "0"),
    amountLeft: fromDecimal(shipment.amount_left_to_pay),
    firstAmountLeft: fromDecimal(shipment.first_amount_left_to_pay),
    laterArrivalsLeft: laterArrivalsLeftOf(shipment),
    fullyPaid: shipment.is_fully_paid,
    debt: fromDecimal(shipment.debt ?? "0"),
    partiallySettled: shipment.settlement_kind === "partial",
    driversLeft: driversLeftOf(shipment),
    ...(shipment.current_park ? { currentPark: shipment.current_park } : {}),
  };
}
