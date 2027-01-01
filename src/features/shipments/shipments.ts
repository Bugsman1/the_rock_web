import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { isIsoDate, isTimeValue } from "@/lib/datetime";
import { amountOrZero, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { parks } from "@/lib/parks";
import type { Park } from "@/lib/parks";
import { isHalfBagCount } from "@/lib/grinding";
import { isValidPhone, phoneToApi } from "@/lib/phone";
import { isOutsideOrVehicle, vehicleIdToApi } from "./shipmentVehicles";

export const transportMethodKeys = ["truck", "hilux", "other"] as const;

export type TransportMethodKey = (typeof transportMethodKeys)[number];

type TransportCostInput = {
  bagCount: number;
  bagFare: number;
  passengerCount: number;
  passengerFare: number;
};

export function bagsCost(bagCount: number, bagFare: number): number {
  return amountOrZero(bagCount) * amountOrZero(bagFare);
}

export function hasBags(bagCount: number): boolean {
  return amountOrZero(bagCount) > 0;
}

export function hasPassengers(passengerCount: number): boolean {
  return amountOrZero(passengerCount) > 0;
}

export function passengersCost(passengerCount: number, passengerFare: number): number {
  return amountOrZero(passengerCount) * amountOrZero(passengerFare);
}

export function transportTotal({
  bagCount,
  bagFare,
  passengerCount,
  passengerFare,
}: TransportCostInput): number {
  return bagsCost(bagCount, bagFare) + passengersCost(passengerCount, passengerFare);
}

export const NOTES_MAX_LENGTH = 1000;

const AGENCY_MAX_LENGTH = 100;

export function transportContactShape(phoneInvalid: string) {
  return {
    transportAgency: z.string().trim().max(AGENCY_MAX_LENGTH),
    driverPhone: z
      .string()
      .trim()
      .refine((phone) => phone === "" || isValidPhone(phone), phoneInvalid),
  };
}

type TransportContact = { transportAgency: string; driverPhone: string };

export function transportContactToApi({ transportAgency, driverPhone }: TransportContact) {
  return {
    transport_agency: transportAgency.trim(),
    driver_phone: driverPhone.trim() === "" ? "" : phoneToApi(driverPhone),
  };
}

export function isNoneOrHalfBags(bags: number): boolean {
  return bags === 0 || isHalfBagCount(bags);
}

type ValidationMessages = {
  required: string;
  bagCountInvalid: string;
  phoneInvalid: string;
  dateInvalid: string;
  timeInvalid: string;
  amountInvalid: string;
  passengerCountInvalid: string;
  passengerFareRequired: string;
  totalBelowPaid: string;
  bagsBelowTest: string;
  taxAboveFare: string;
};

export function createNewShipmentSchema(
  messages: ValidationMessages,
  alreadyPaid = 0,
  testBags = 0,
  laterBags = 0,
  requiresPark: (mill: string) => boolean = () => false,
) {
  return z
    .object({
      customerName: z.string().trim().min(1, messages.required),
      phone: z
        .string()
        .trim()
        .min(1, { message: messages.required, abort: true })
        .refine(isValidPhone, messages.phoneInvalid),
      arrivalDate: z
        .string()
        .min(1, { message: messages.required, abort: true })
        .refine(isIsoDate, messages.dateInvalid),
      arrivalTime: z
        .string()
        .min(1, { message: messages.required, abort: true })
        .refine(isTimeValue, messages.timeInvalid),
      bagCount: z.union([z.nan(), z.number().refine(isNoneOrHalfBags, messages.bagCountInvalid)], {
        error: messages.bagCountInvalid,
      }),
      transportMethod: z.enum(transportMethodKeys),
      passengersTransportMethod: z.union([z.literal(""), z.enum(transportMethodKeys)]),
      vehicle: z.string().refine(isOutsideOrVehicle),
      passengersVehicle: z.string().refine(isOutsideOrVehicle),
      taxPerBag: z.union([z.nan(), z.number().min(0, messages.amountInvalid)], {
        error: messages.amountInvalid,
      }),
      source: z.string().trim().min(1, messages.required),
      ...transportContactShape(messages.phoneInvalid),
      bagFare: z.union([z.nan(), z.number().min(0, messages.amountInvalid)], {
        error: messages.amountInvalid,
      }),
      passengerCount: z.union(
        [
          z.nan(),
          z.number().int(messages.passengerCountInvalid).min(0, messages.passengerCountInvalid),
        ],
        { error: messages.passengerCountInvalid },
      ),
      passengerFare: z.union([z.nan(), z.number().min(0, messages.amountInvalid)], {
        error: messages.amountInvalid,
      }),
      unloadingFare: z.union([z.nan(), z.number().min(0, messages.amountInvalid)], {
        error: messages.amountInvalid,
      }),
      debt: z.union([z.nan(), z.number().min(0, messages.amountInvalid)], {
        error: messages.amountInvalid,
      }),
      debtNotes: z.string().max(NOTES_MAX_LENGTH),
      mill: z.string().min(1, messages.required),
      park: z.union([z.literal(""), z.enum(parks)]),
      notes: z.string().max(NOTES_MAX_LENGTH),
      paidFromDailyCash: z.boolean(),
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
    .refine((values) => !requiresPark(values.mill) || values.park !== "", {
      path: ["park"],
      message: messages.required,
      when: () => true,
    })
    .superRefine((values, context) => {
      const total = transportTotal(values);

      if (testBags > 0 && amountOrZero(values.bagCount) + laterBags <= testBags) {
        context.addIssue({ code: "custom", path: ["bagCount"], message: messages.bagsBelowTest });
      }

      if (alreadyPaid > total) {
        context.addIssue({ code: "custom", path: ["bagFare"], message: messages.totalBelowPaid });
      }
    });
}

export type NewShipmentValues = z.infer<ReturnType<typeof createNewShipmentSchema>>;

type ShipmentField = keyof NewShipmentValues;

const shipmentFields: readonly ShipmentField[] = [
  "customerName",
  "phone",
  "arrivalDate",
  "arrivalTime",
  "bagCount",
  "transportMethod",
  "passengersTransportMethod",
  "vehicle",
  "passengersVehicle",
  "taxPerBag",
  "source",
  "transportAgency",
  "driverPhone",
  "bagFare",
  "passengerCount",
  "passengerFare",
  "unloadingFare",
  "debt",
  "debtNotes",
  "mill",
  "park",
  "notes",
  "paidFromDailyCash",
];

const fieldOfApi: Readonly<Record<string, ShipmentField>> = {
  customer: "customerName",
  arrival_date: "arrivalDate",
  bags_count: "bagCount",
  transport_method: "transportMethod",
  passengers_transport_method: "passengersTransportMethod",
  vehicle: "vehicle",
  passengers_vehicle: "passengersVehicle",
  tax_per_bag: "taxPerBag",
  source: "source",
  transport_agency: "transportAgency",
  driver_phone: "driverPhone",
  bag_transport_cost_per_bag: "bagFare",
  passengers_count: "passengerCount",
  passenger_transport_cost_per_person: "passengerFare",
  unloading_cost_per_bag: "unloadingFare",
  project: "mill",
  park: "park",
  notes: "notes",
  current_payment: "paidFromDailyCash",
};

export function isShipmentField(value: string): value is ShipmentField {
  return shipmentFields.some((field) => field === value);
}

type ShipmentTarget = {
  customerId: string;
  arrivedAt: IsoTimestamp;
  /** Left out when not sent at all; "" clears it. */
  park?: Park | "";
};

export function shipmentToApi(
  values: NewShipmentValues,
  { customerId, arrivedAt, park }: ShipmentTarget,
) {
  return {
    customer: Number(customerId),
    arrival_date: arrivedAt,
    bags_count: amountOrZero(values.bagCount),
    bag_transport_cost_per_bag: toMoneyDecimal(amountOrZero(values.bagFare)),
    passengers_count: amountOrZero(values.passengerCount),
    passenger_transport_cost_per_person: toMoneyDecimal(amountOrZero(values.passengerFare)),
    unloading_cost_per_bag: Number.isNaN(values.unloadingFare)
      ? null
      : toMoneyDecimal(values.unloadingFare),
    transport_method: values.transportMethod,
    passengers_transport_method: values.passengersTransportMethod,
    vehicle: vehicleIdToApi(values.vehicle),
    passengers_vehicle:
      values.passengersTransportMethod === "" ? null : vehicleIdToApi(values.passengersVehicle),
    tax_per_bag: toMoneyDecimal(values.vehicle === "" ? 0 : amountOrZero(values.taxPerBag)),
    source: values.source.trim(),
    ...transportContactToApi(values),
    project: Number(values.mill),
    ...(park === undefined ? {} : { park }),
    notes: values.notes.trim(),
  };
}

type DriversTransportInput = TransportCostInput &
  Pick<NewShipmentValues, "vehicle" | "passengersVehicle" | "passengersTransportMethod">;

export function driversTransportTotal(values: DriversTransportInput): number {
  const passengersCarrier =
    values.passengersTransportMethod === "" ? values.vehicle : values.passengersVehicle;

  return (
    (values.vehicle === "" ? bagsCost(values.bagCount, values.bagFare) : 0) +
    (passengersCarrier === "" ? passengersCost(values.passengerCount, values.passengerFare) : 0)
  );
}

export function firstPaymentToApi(values: NewShipmentValues) {
  const total = driversTransportTotal(values);

  return values.paidFromDailyCash && total > 0
    ? { current_payment: toMoneyDecimal(total), pay_from_daily_cash: true }
    : {};
}

export function shipmentErrorsFromApi(errors: BackendFieldErrors): FieldErrors<ShipmentField> {
  const fieldErrors: FieldErrors<ShipmentField> = {};

  for (const [apiField, message] of Object.entries(errors)) {
    const field = fieldOfApi[apiField];

    if (field !== undefined && fieldErrors[field] === undefined) {
      fieldErrors[field] = message;
    }
  }

  return fieldErrors;
}
