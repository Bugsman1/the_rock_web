import {
  apiClient,
  attachmentFileName,
  backendFieldErrors,
  deleteResult,
  idempotent,
  notFound,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { cancelReasonErrorsFromApi, cancelReasonToApi } from "@/lib/cancelReason";
import type { CancelReasonValues } from "@/lib/cancelReason";
import { customerToApi, matchCustomer } from "@/lib/customers";
import { getCustomersWithPhone } from "@/lib/customersApi";
import type { Locale } from "@/i18n/locales";
import { combineDateAndTime } from "@/lib/datetime";
import { amountOrZero } from "@/lib/format";
import { MAX_PAGE_SIZE } from "@/lib/api/pagination";
import type { Park } from "@/lib/parks";
import { parkTransferFromApi } from "./parkTransfers";
import type { ParkTransfer } from "./parkTransfers";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import { firstPaymentToApi, shipmentErrorsFromApi, shipmentToApi } from "./shipments";
import { vehicleChoiceFromApi } from "./shipmentVehicles";
import type { VehicleChoice } from "./shipmentVehicles";
import { shipmentDetailFromApi } from "./shipmentDetail";
import type { ShipmentDetail } from "./shipmentDetail";
import { debtErrorsFromApi, debtToApi } from "./shipmentPayments";
import { bagCountErrorsFromApi, bagCountToApi } from "./shipmentBagCounts";
import { storageFromApi, topCustomersFromApi } from "./shipmentStorage";
import type { ProjectStorage, ProjectTopCustomers } from "./shipmentStorage";
import type { BagCountKind, BagCountValues } from "./shipmentBagCounts";
import type { NewShipmentValues } from "./shipments";
import type { DebtValues } from "./shipmentPayments";
import { FIRST_ARRIVAL, arrivalErrorsFromApi, arrivalToApi } from "./shipmentArrivals";
import type { ArrivalValues } from "./shipmentArrivals";

type SaveShipmentResult = SaveResult<keyof NewShipmentValues>;

type Failure = Extract<SaveShipmentResult, { ok: false }>;

async function customerIdFor(
  values: NewShipmentValues,
  phoneTaken: (owner: string) => string,
): Promise<{ ok: true; id: string } | Failure> {
  const match = matchCustomer(
    await getCustomersWithPhone(values.phone, values.mill),
    values.customerName,
    values.phone,
  );

  if (match.kind === "existing") {
    return { ok: true, id: match.customer.id };
  }

  if (match.kind === "phoneTaken") {
    return { ok: false, fieldErrors: { phone: phoneTaken(match.owner.name) }, failed: false };
  }

  const { data } = await apiClient.POST("/api/v1/customers/", {
    body: {
      ...customerToApi({ name: values.customerName, phone: values.phone }),
      project: Number(values.mill),
    },
  });

  return data === undefined ? saveFailed : { ok: true, id: String(data.id) };
}

export async function createShipment(
  values: NewShipmentValues,
  phoneTaken: (owner: string) => string,
  park?: Park | "",
): Promise<{ ok: true; id: string; debtFailed: boolean } | Failure> {
  const arrivedAt = combineDateAndTime(values.arrivalDate, values.arrivalTime);

  if (arrivedAt === undefined) {
    return saveFailed;
  }

  const customer = await customerIdFor(values, phoneTaken);

  if (!customer.ok) {
    return customer;
  }

  const { data, response, error } = await apiClient.POST("/api/v1/shipments/", {
    body: {
      ...shipmentToApi(values, {
        customerId: customer.id,
        arrivedAt,
        ...(park === undefined ? {} : { park }),
      }),
      ...firstPaymentToApi(values),
    },
  });

  if (data !== undefined) {
    const id = String(data.id);
    const debt = amountOrZero(values.debt);
    const debtFailed =
      debt > 0 &&
      !(await addDebt(id, { arrival: FIRST_ARRIVAL, amount: debt, notes: values.debtNotes })).ok;

    return { ok: true, id, debtFailed };
  }

  const outcome = saveOutcome(response, error, shipmentErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function updateShipment(
  shipmentId: string,
  values: NewShipmentValues,
  phoneTaken: (owner: string) => string,
  park?: Park | "",
): Promise<SaveShipmentResult> {
  const arrivedAt = combineDateAndTime(values.arrivalDate, values.arrivalTime);

  if (arrivedAt === undefined) {
    return saveFailed;
  }

  const customer = await customerIdFor(values, phoneTaken);

  if (!customer.ok) {
    return customer;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/shipments/{id}/", {
    params: { path: { id: Number(shipmentId) } },
    body: shipmentToApi(values, {
      customerId: customer.id,
      arrivedAt,
      ...(park === undefined ? {} : { park }),
    }),
  });

  return saveOutcome(response, error, shipmentErrorsFromApi);
}

export async function getShipment(shipmentId: string): Promise<ShipmentDetail> {
  if (!isRecordId(shipmentId)) {
    notFound();
  }

  return shipmentDetailFromApi(
    unwrap(
      await apiClient.GET("/api/v1/shipments/{id}/", {
        params: { path: { id: Number(shipmentId) } },
      }),
    ),
  );
}

export async function addDebt(
  shipmentId: string,
  values: DebtValues,
): Promise<SaveResult<keyof DebtValues>> {
  const { response, error } = await apiClient.POST("/api/v1/shipment-debts/", {
    body: debtToApi(shipmentId, values),
  });

  return saveOutcome(response, error, debtErrorsFromApi);
}

export async function cancelShipment(
  shipmentId: string,
  values: CancelReasonValues,
): Promise<SaveResult<keyof CancelReasonValues>> {
  const { response, error } = await apiClient.POST("/api/v1/shipments/{id}/cancel/", {
    params: { path: { id: Number(shipmentId) } },
    body: cancelReasonToApi(values),
  });

  return saveOutcome(response, error, cancelReasonErrorsFromApi);
}

export async function setBagCount(
  shipmentId: string,
  kind: BagCountKind,
  values: BagCountValues,
): Promise<SaveResult<keyof BagCountValues>> {
  const { response, error } =
    kind === "takenBackBags" && values.arrival !== FIRST_ARRIVAL
      ? await apiClient.PATCH("/api/v1/shipment-arrivals/{id}/", {
          params: { path: { id: Number(values.arrival) } },
          body: bagCountToApi(kind, values),
        })
      : await apiClient.PATCH("/api/v1/shipments/{id}/", {
          params: { path: { id: Number(shipmentId) } },
          body: bagCountToApi(kind, values),
        });

  return saveOutcome(response, error, (errors) => bagCountErrorsFromApi(kind, errors));
}

type ArrivalTarget = { shipmentId: string } | { arrivalId: string };

export async function saveArrival(
  target: ArrivalTarget,
  values: ArrivalValues,
  hasParks = false,
): Promise<SaveResult<keyof ArrivalValues>> {
  const { response, error } =
    "arrivalId" in target
      ? await apiClient.PATCH("/api/v1/shipment-arrivals/{id}/", {
          params: { path: { id: Number(target.arrivalId) } },
          body: arrivalToApi(values, hasParks),
        })
      : await apiClient.POST("/api/v1/shipment-arrivals/", {
          body: {
            ...arrivalToApi(values, hasParks),
            shipment: Number(target.shipmentId),
            arrival_date: new Date().toISOString(),
          },
        });

  return saveOutcome(response, error, arrivalErrorsFromApi);
}

export async function deleteArrival(arrivalId: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/shipment-arrivals/{id}/", {
    params: { path: { id: Number(arrivalId) } },
  });

  return deleteResult(response, error);
}

type Invoice = {
  file: Blob;
  fileName: string | undefined;
};

export type InvoicePart = "all" | "bags" | "passengers" | "taken_back";

export async function getInvoice(
  shipmentId: string,
  locale: Locale,
  part: InvoicePart = "all",
  arrival: string = FIRST_ARRIVAL,
): Promise<Invoice | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/shipments/{id}/invoice/", {
    params: {
      path: { id: Number(shipmentId) },
      query: {
        format: "pdf",
        lang: locale,
        ...(part === "all" ? {} : { part }),
        ...(arrival === FIRST_ARRIVAL ? {} : { arrival: Number(arrival) }),
      },
    },
    parseAs: "blob",
  });

  return data === undefined
    ? undefined
    : { file: data, fileName: attachmentFileName(response.headers.get("Content-Disposition")) };
}

export async function getTopCustomersByBags(): Promise<readonly ProjectTopCustomers[]> {
  return topCustomersFromApi(
    unwrap(await apiClient.GET("/api/v1/customers/top-by-bags/per-project/")),
  );
}

export async function getStorageSummary(project?: ProjectId): Promise<readonly ProjectStorage[]> {
  const query = project === undefined ? {} : { project: Number(project) };

  return storageFromApi(
    unwrap(await apiClient.GET("/api/v1/shipments/summary/", { params: { query } })),
  );
}

export async function getVehicleChoices(): Promise<readonly VehicleChoice[]> {
  return unwrap(await apiClient.GET("/api/v1/shipments/vehicle-choices/")).map(
    vehicleChoiceFromApi,
  );
}

export async function getParkTransfers(shipmentId: string): Promise<readonly ParkTransfer[]> {
  const result = unwrap(
    await apiClient.GET("/api/v1/park-transfers/", {
      params: {
        query: { shipment: Number(shipmentId), ordering: "created_at", page_size: MAX_PAGE_SIZE },
      },
    }),
  );

  return result.results.map(parkTransferFromApi);
}

export async function createParkTransfer(
  shipmentId: string,
  toPark: Park,
  notes: string,
  key: string,
): Promise<SaveResult<never>> {
  const { response, error } = await apiClient.POST("/api/v1/park-transfers/", {
    params: idempotent(key),
    body: { shipment: Number(shipmentId), to_park: toPark, notes: notes.trim() },
  });

  return saveOutcome(response, error, () => ({}));
}

export async function deleteParkTransfer(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/park-transfers/{id}/", {
    params: { path: { id: Number(id) } },
  });
  const result = deleteResult(response, error);

  // This refusal can also come under a field ("shipment": not the last transfer).
  return result.ok || result.reason !== undefined
    ? result
    : { ok: false, reason: Object.values(backendFieldErrors(error))[0] };
}
