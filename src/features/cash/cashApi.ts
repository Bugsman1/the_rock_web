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
import { PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import type { IsoTimestamp } from "@/lib/format";
import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import { parkStatementFromApi } from "./parkStatement";
import type { ParkStatement, ParkStatementQuery } from "./parkStatement";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import type { ShipmentRecord } from "@/lib/shipments";
import { getShipments } from "@/lib/shipmentsApi";
import {
  balanceFromApi,
  cancelErrorsFromApi,
  categoryFromApi,
  transactionErrorsFromApi,
  transactionToApi,
} from "./cash";
import { customCategoryFromApi } from "./cashCategories";
import type { CustomCategory } from "./cashCategories";
import { fundingErrorsFromApi, fundingToApi } from "./dailyFunding";
import type { FundingValues } from "./dailyFunding";
import { paymentErrorsFromApi, paymentToApi } from "./transportPayments";
import type { PaymentValues } from "./transportPayments";
import {
  customCategoryErrorsFromApi,
  customCategoryToApi,
  transactionFromApi,
} from "@/lib/cashTransactions";
import type { CustomCategoryValues, SavedCategory } from "@/lib/cashTransactions";
import type { CancelValues, CashCategory, ProjectBalance, TransactionValues } from "./cash";
import type { CashTransaction, TransactionType } from "@/lib/cashTransactions";
import type { CashFilter } from "./cashQuery";

function numberOr(value: string): number | undefined {
  return value === "" ? undefined : Number(value);
}

function textOr(value: string): string | undefined {
  return value === "" ? undefined : value;
}

export async function getBalances(project?: ProjectId): Promise<readonly ProjectBalance[]> {
  const result = await apiClient.GET("/api/v1/cash-transactions/balance/", {
    params: { query: project === undefined ? {} : { project: Number(project) } },
  });

  return unwrap(result).map(balanceFromApi);
}

export async function getCategories(): Promise<readonly CashCategory[]> {
  return unwrap(await apiClient.GET("/api/v1/cash-transactions/categories/")).map(categoryFromApi);
}

export async function getTransactionPage(
  project: ProjectId,
  filter: CashFilter,
  page: number,
): Promise<Page<CashTransaction>> {
  const result = await apiClient.GET("/api/v1/cash-transactions/", {
    params: {
      query: {
        page,
        page_size: PAGE_SIZE,
        search: textOr(filter.search),
        transaction_type: filter.type,
        cash_box: filter.cashBox,
        ...(filter.cashBox === undefined ? { exclude_refiners_share: true } : {}),
        ...(filter.categories.length === 0 ? {} : { category__in: [...filter.categories] }),
        customer: numberOr(filter.customer),
        supplier: numberOr(filter.supplier),
        project: Number(project),
        transaction_date__date__gte: textOr(filter.from),
        transaction_date__date__lte: textOr(filter.to),
      },
    },
  });

  return toPage(unwrap(result), page, transactionFromApi);
}

export async function getTransaction(id: string): Promise<CashTransaction | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/cash-transactions/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : transactionFromApi(unwrap(result));
}

export async function createTransaction(
  project: ProjectId,
  type: TransactionType,
  values: TransactionValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof TransactionValues>> {
  const { response, error } = await apiClient.POST("/api/v1/cash-transactions/", {
    params: idempotent(key),
    body: transactionToApi(project, type, values, at),
  });

  return saveOutcome(response, error, transactionErrorsFromApi);
}

export async function updateTransaction(
  transaction: CashTransaction,
  values: TransactionValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof TransactionValues>> {
  if (!isRecordId(transaction.id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/cash-transactions/{id}/", {
    params: { path: { id: Number(transaction.id) } },
    body: transactionToApi(transaction.project, transaction.type, values, at),
  });

  return saveOutcome(response, error, transactionErrorsFromApi);
}

export async function deleteTransaction(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/cash-transactions/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function cancelTransaction(
  id: string,
  values: CancelValues,
): Promise<SaveResult<keyof CancelValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.POST("/api/v1/cash-transactions/{id}/cancel/", {
    params: { path: { id: Number(id) } },
    body: { reason: values.reason.trim() },
  });

  return saveOutcome(response, error, cancelErrorsFromApi);
}

export async function createCustomCategory(
  values: CustomCategoryValues,
  key: string,
): Promise<SavedCategory<CustomCategory>> {
  const { data, response, error } = await apiClient.POST("/api/v1/cash-categories/", {
    params: idempotent(key),
    body: customCategoryToApi(values),
  });

  if (data !== undefined) {
    return { ok: true, category: customCategoryFromApi(data) };
  }

  const outcome = saveOutcome(response, error, customCategoryErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function fundDailyCash(
  project: ProjectId,
  values: FundingValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof FundingValues>> {
  const { response, error } = await apiClient.POST("/api/v1/daily-cash-fundings/", {
    params: idempotent(key),
    body: fundingToApi(project, values, at),
  });

  return saveOutcome(response, error, fundingErrorsFromApi);
}

export function getTransportToPay(project: ProjectId): Promise<readonly ShipmentRecord[]> {
  return getShipments({ project, fullyPaid: false });
}

export async function payTransport(
  shipmentId: string,
  values: PaymentValues,
  paidAt: IsoTimestamp,
): Promise<SaveResult<keyof PaymentValues>> {
  const { response, error } = await apiClient.POST("/api/v1/shipment-payments/", {
    body: paymentToApi(values, shipmentId, paidAt),
  });

  return saveOutcome(response, error, paymentErrorsFromApi);
}

function parkStatementApiQuery(project: ProjectId, { park, from, to }: ParkStatementQuery) {
  return {
    project: Number(project),
    park,
    date__gte: textOr(from),
    date__lte: textOr(to),
  };
}

export async function getParkStatement(
  project: ProjectId,
  query: ParkStatementQuery,
): Promise<ParkStatement> {
  return parkStatementFromApi(
    unwrap(
      await apiClient.GET("/api/v1/cash-transactions/park-statement/", {
        params: { query: parkStatementApiQuery(project, query) },
      }),
    ),
  );
}

export async function getParkStatementPdf(
  project: ProjectId,
  query: ParkStatementQuery,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/cash-transactions/park-statement/pdf/", {
    params: { query: { ...parkStatementApiQuery(project, query), lang: language } },
    parseAs: "blob",
  });

  return data === undefined
    ? undefined
    : {
        file: data,
        fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
      };
}
