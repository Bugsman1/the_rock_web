import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import {
  apiClient,
  attachmentFileName,
  deleteResult,
  idempotent,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { fetchAllPages, MAX_PAGE_SIZE } from "@/lib/api/pagination";
import {
  accountCategoryFromApi,
  accountTransactionErrorsFromApi,
  statementRangeToApi,
  withProjects,
} from "@/lib/accountStatement";
import type {
  AccountCategory,
  AccountStatement,
  AccountTransactionValues,
  StatementRange,
} from "@/lib/accountStatement";
import { customCategoryErrorsFromApi, customCategoryToApi } from "@/lib/cashTransactions";
import type { CustomCategoryValues, SavedCategory } from "@/lib/cashTransactions";
import type { IsoTimestamp } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import {
  vehicleErrorsFromApi,
  vehicleFromApi,
  vehicleStatementFromApi,
  vehicleToApi,
  vehicleTransactionToApi,
} from "./vehicles";
import type { Vehicle, VehicleValues } from "./vehicles";

export async function getVehicles(): Promise<readonly Vehicle[]> {
  const vehicles = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/vehicles/", {
        params: { query: { page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return vehicles.map(vehicleFromApi);
}

export async function getVehicle(id: string): Promise<Vehicle | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/vehicles/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : vehicleFromApi(unwrap(result));
}

export async function getVehicleStatement(
  id: string,
  range: StatementRange,
): Promise<AccountStatement> {
  const result = await apiClient.GET("/api/v1/vehicles/{id}/statement/", {
    params: { path: { id: Number(id) }, query: statementRangeToApi(range) },
  });

  const statement = vehicleStatementFromApi(unwrap(result));
  const transactions = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/vehicle-transactions/", {
        params: { query: { vehicle: Number(id), page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return withProjects(statement, transactions);
}

export async function getVehicleStatementPdf(
  id: string,
  range: StatementRange,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const { data, response } = await apiClient.GET("/api/v1/vehicles/{id}/statement/pdf/", {
    params: {
      path: { id: Number(id) },
      query: { ...statementRangeToApi(range), format: "pdf", lang: language },
    },
    parseAs: "blob",
  });

  return data === undefined
    ? undefined
    : {
        file: data,
        fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
      };
}

export async function createVehicle(
  values: VehicleValues,
  key: string,
): Promise<SaveResult<keyof VehicleValues>> {
  const { response, error } = await apiClient.POST("/api/v1/vehicles/", {
    params: idempotent(key),
    body: vehicleToApi(values),
  });

  return saveOutcome(response, error, vehicleErrorsFromApi);
}

export async function updateVehicle(
  id: string,
  values: VehicleValues,
): Promise<SaveResult<keyof VehicleValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/vehicles/{id}/", {
    params: { path: { id: Number(id) } },
    body: vehicleToApi(values),
  });

  return saveOutcome(response, error, vehicleErrorsFromApi);
}

export async function deleteVehicle(id: string): Promise<DeleteResult> {
  if (!isRecordId(id)) {
    return { ok: false, reason: undefined };
  }

  const { response, error } = await apiClient.DELETE("/api/v1/vehicles/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getVehicleCategories(): Promise<readonly AccountCategory[]> {
  const categories = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/vehicle-categories/", {
        params: { query: { page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return categories.map(accountCategoryFromApi);
}

export async function createVehicleCategory(
  values: CustomCategoryValues,
  key: string,
): Promise<SavedCategory<AccountCategory>> {
  const { data, response, error } = await apiClient.POST("/api/v1/vehicle-categories/", {
    params: idempotent(key),
    body: customCategoryToApi(values),
  });

  if (data !== undefined) {
    return { ok: true, category: accountCategoryFromApi(data) };
  }

  const outcome = saveOutcome(response, error, customCategoryErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function createVehicleTransaction(
  vehicle: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof AccountTransactionValues>> {
  const { response, error } = await apiClient.POST("/api/v1/vehicle-transactions/", {
    params: idempotent(key),
    body: vehicleTransactionToApi(vehicle, values, at),
  });

  return saveOutcome(response, error, accountTransactionErrorsFromApi);
}

export async function updateVehicleTransaction(
  vehicle: string,
  id: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof AccountTransactionValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/vehicle-transactions/{id}/", {
    params: { path: { id: Number(id) } },
    body: vehicleTransactionToApi(vehicle, values, at),
  });

  return saveOutcome(response, error, accountTransactionErrorsFromApi);
}

export async function deleteVehicleTransaction(id: string): Promise<DeleteResult> {
  if (!isRecordId(id)) {
    return { ok: false, reason: undefined };
  }

  const { response, error } = await apiClient.DELETE("/api/v1/vehicle-transactions/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
