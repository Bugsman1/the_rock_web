import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { amountOrZero, fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { parks } from "@/lib/parks";
import type { Park } from "@/lib/parks";
import { formatPhone } from "@/lib/phone";
import {
  NOTES_MAX_LENGTH,
  hasBags,
  hasPassengers,
  isNoneOrHalfBags,
  transportContactShape,
  transportContactToApi,
  transportMethodKeys,
  transportTotal,
} from "./shipments";
import type { TransportMethodKey } from "./shipments";
import { isOutsideOrVehicle, vehicleIdToApi } from "./shipmentVehicles";

export const FIRST_ARRIVAL = "";

export type ShipmentArrival = {
  id: string;
  number: number;
  arrivedAt: IsoTimestamp;
  bagCount: number;
  takenBackBags: number;
  transportMethod: TransportMethodKey;
  vehicle: { id: string; name: string } | undefined;
  bagFare: number;
  passengerCount: number;
  passengerFare: number;
  taxPerBag: number;
  unloadingFare: number | undefined;
  transportTotal: number;
  paid: number;
  transportAgency: string;
  driverPhone: string;
  notes: string;
  park?: Park;
};

export function arrivalFromApi(
  arrival: ApiSchema<"ShipmentArrival">,
  index: number,
): ShipmentArrival {
  return {
    id: String(arrival.id),
    number: index + 2,
    arrivedAt: arrival.arrival_date,
    bagCount: arrival.bags_count ?? 0,
    takenBackBags: arrival.taken_back_bags_count ?? 0,
    transportMethod: arrival.transport_method,
    vehicle:
      arrival.vehicle === null || arrival.vehicle === undefined
        ? undefined
        : { id: String(arrival.vehicle), name: arrival.vehicle_name },
    bagFare: fromDecimal(arrival.bag_transport_cost_per_bag ?? "0"),
    passengerCount: arrival.passengers_count ?? 0,
    passengerFare: fromDecimal(arrival.passenger_transport_cost_per_person ?? "0"),
    taxPerBag: fromDecimal(arrival.tax_per_bag ?? "0"),
    unloadingFare:
      arrival.unloading_cost_per_bag === null || arrival.unloading_cost_per_bag === undefined
        ? undefined
        : fromDecimal(arrival.unloading_cost_per_bag),
    transportTotal: fromDecimal(arrival.transport_total),
    paid: fromDecimal(arrival.current_payment),
    transportAgency: arrival.transport_agency ?? "",
    driverPhone: formatPhone(arrival.driver_phone ?? ""),
    notes: arrival.notes ?? "",
    ...(arrival.park ? { park: arrival.park } : {}),
  };
}

type ArrivalMessages = {
  required: string;
  bagCountInvalid: string;
  amountInvalid: string;
  passengerCountInvalid: string;
  passengerFareRequired: string;
  totalBelowPaid: string;
  taxAboveFare: string;
  phoneInvalid: string;
};

const amount = (message: string) =>
  z.union([z.nan(), z.number().min(0, message)], { error: message });

export function createArrivalSchema(messages: ArrivalMessages, alreadyPaid = 0) {
  return z
    .object({
      bagCount: z.union([z.nan(), z.number().refine(isNoneOrHalfBags, messages.bagCountInvalid)], {
        error: messages.bagCountInvalid,
      }),
      transportMethod: z.enum(transportMethodKeys),
      vehicle: z.string().refine(isOutsideOrVehicle),
      taxPerBag: amount(messages.amountInvalid),
      bagFare: amount(messages.amountInvalid),
      passengerCount: z.union(
        [
          z.nan(),
          z.number().int(messages.passengerCountInvalid).min(0, messages.passengerCountInvalid),
        ],
        { error: messages.passengerCountInvalid },
      ),
      passengerFare: amount(messages.amountInvalid),
      unloadingFare: amount(messages.amountInvalid),
      ...transportContactShape(messages.phoneInvalid),
      notes: z.string().max(NOTES_MAX_LENGTH),
      park: z.union([z.literal(""), z.enum(parks)]),
    })
    .refine((values) => !hasBags(values.bagCount) || !Number.isNaN(values.bagFare), {
      path: ["bagFare"],
      message: messages.required,
      when: () => true,
    })
    .refine(
      (values) =>
        values.vehicle === "" || amountOrZero(values.taxPerBag) <= amountOrZero(values.bagFare),
      { path: ["taxPerBag"], message: messages.taxAboveFare, when: () => true },
    )
    .refine(
      (values) => !hasPassengers(values.passengerCount) || amountOrZero(values.passengerFare) > 0,
      { path: ["passengerFare"], message: messages.passengerFareRequired, when: () => true },
    )
    .refine((values) => transportTotal(values) >= alreadyPaid, {
      path: ["bagFare"],
      message: messages.totalBelowPaid,
      when: () => true,
    });
}

export type ArrivalValues = z.infer<ReturnType<typeof createArrivalSchema>>;

/** A new arrival starts in the park the shipment's bags are in now. */
export function arrivalFormValues(
  arrival: ShipmentArrival | undefined,
  currentPark?: Park,
): ArrivalValues {
  return arrival === undefined
    ? {
        bagCount: Number.NaN,
        transportMethod: transportMethodKeys[0],
        vehicle: "",
        taxPerBag: Number.NaN,
        bagFare: Number.NaN,
        passengerCount: Number.NaN,
        passengerFare: Number.NaN,
        unloadingFare: Number.NaN,
        transportAgency: "",
        driverPhone: "",
        notes: "",
        park: currentPark ?? "",
      }
    : {
        bagCount: arrival.bagCount,
        transportMethod: arrival.transportMethod,
        vehicle: arrival.vehicle?.id ?? "",
        taxPerBag: arrival.vehicle === undefined ? Number.NaN : arrival.taxPerBag,
        bagFare: arrival.bagFare,
        passengerCount: arrival.passengerCount,
        passengerFare: arrival.passengerFare,
        unloadingFare: arrival.unloadingFare ?? Number.NaN,
        transportAgency: arrival.transportAgency,
        driverPhone: arrival.driverPhone,
        notes: arrival.notes,
        park: arrival.park ?? "",
      };
}

export function arrivalToApi(values: ArrivalValues, hasParks = false) {
  return {
    bags_count: amountOrZero(values.bagCount),
    transport_method: values.transportMethod,
    vehicle: vehicleIdToApi(values.vehicle),
    tax_per_bag: toMoneyDecimal(values.vehicle === "" ? 0 : amountOrZero(values.taxPerBag)),
    bag_transport_cost_per_bag: toMoneyDecimal(amountOrZero(values.bagFare)),
    passengers_count: amountOrZero(values.passengerCount),
    passenger_transport_cost_per_person: toMoneyDecimal(amountOrZero(values.passengerFare)),
    unloading_cost_per_bag: Number.isNaN(values.unloadingFare)
      ? null
      : toMoneyDecimal(values.unloadingFare),
    ...transportContactToApi(values),
    notes: values.notes.trim(),
    ...(hasParks && values.park !== "" ? { park: values.park } : {}),
  };
}

const arrivalFieldOfApi: Readonly<Record<string, keyof ArrivalValues>> = {
  bags_count: "bagCount",
  taken_back_bags_count: "bagCount",
  arrival_date: "bagCount",
  shipment: "bagCount",
  non_field_errors: "bagCount",
  transport_method: "transportMethod",
  vehicle: "vehicle",
  tax_per_bag: "taxPerBag",
  bag_transport_cost_per_bag: "bagFare",
  passengers_count: "passengerCount",
  passenger_transport_cost_per_person: "passengerFare",
  unloading_cost_per_bag: "unloadingFare",
  transport_agency: "transportAgency",
  driver_phone: "driverPhone",
  notes: "notes",
  park: "park",
};

export function arrivalErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof ArrivalValues> {
  const fieldErrors: FieldErrors<keyof ArrivalValues> = {};

  for (const [apiField, message] of Object.entries(errors)) {
    const field = arrivalFieldOfApi[apiField];

    if (field !== undefined && fieldErrors[field] === undefined) {
      fieldErrors[field] = message;
    }
  }

  return fieldErrors;
}
