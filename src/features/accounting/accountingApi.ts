import {
  apiClient,
  attachmentFileName,
  deleteResult,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import { transactionFromApi } from "@/lib/cashTransactions";
import type { CashTransaction } from "@/lib/cashTransactions";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import {
  isParkHalfOfCost,
  isRefinersHalfOfPay,
  listedReturnFromApi,
  payablesFromApi,
  profitAndLossFromApi,
  projectProfitFromApi,
  receivablesFromApi,
  returnErrorsFromApi,
  returnToApi,
  shipmentReturnsFromApi,
  summaryFromApi,
} from "./accounting";
import type {
  AccountingSummary,
  Payables,
  Period,
  ProfitAndLoss,
  ProjectProfit,
  Receivables,
  ReturnsFilter,
  ReturnValues,
  ShipmentReturn,
} from "./accounting";
import { categoryStatementFromApi } from "./categoryStatement";
import type { CategoryStatement } from "./categoryStatement";

function reportQuery(period: Period, project?: ProjectId) {
  return {
    date__gte: period.from,
    date__lte: period.to,
    ...(project === undefined ? {} : { project: Number(project) }),
  };
}

export async function getProjectProfits(period: Period): Promise<readonly ProjectProfit[]> {
  const result = await apiClient.GET("/api/v1/accounting/profit-loss/", {
    params: { query: reportQuery(period) },
  });

  return unwrap(result).by_project.map(projectProfitFromApi);
}

export async function getProfitAndLoss(
  project: ProjectId,
  period: Period,
  signal: AbortSignal,
): Promise<ProfitAndLoss> {
  const result = await apiClient.GET("/api/v1/accounting/profit-loss/", {
    params: { query: reportQuery(period, project) },
    signal,
  });

  return profitAndLossFromApi(unwrap(result));
}

export async function getSummary(
  project: ProjectId,
  period: Period,
  signal: AbortSignal,
): Promise<AccountingSummary | undefined> {
  const result = await apiClient.GET("/api/v1/accounting/summary/", {
    params: { query: reportQuery(period, project) },
    signal,
  });
  const row = unwrap(result).find((summary) => String(summary.project) === project);

  return row === undefined ? undefined : summaryFromApi(row);
}

export async function getReceivables(
  project: ProjectId,
  signal: AbortSignal,
): Promise<Receivables> {
  const result = await apiClient.GET("/api/v1/accounting/receivables/", {
    params: { query: { project: Number(project) } },
    signal,
  });

  return receivablesFromApi(unwrap(result));
}

export async function getPayables(project: ProjectId, signal: AbortSignal): Promise<Payables> {
  const result = await apiClient.GET("/api/v1/accounting/payables/", {
    params: { query: { project: Number(project) } },
    signal,
  });

  return payablesFromApi(unwrap(result));
}

export async function getPendingPage(
  project: ProjectId,
  search: string,
  page: number,
  signal?: AbortSignal,
): Promise<Page<CashTransaction>> {
  const result = await apiClient.GET("/api/v1/cash-transactions/", {
    params: {
      query: {
        project: Number(project),
        status: "pending",
        // Lists an unloading, a transfer or a refiner's pay once.
        exclude_refiners_share: true,
        ...(search === "" ? {} : { search }),
        page,
        page_size: PAGE_SIZE,
      },
    },
    signal,
  });

  const pending = toPage(unwrap(result), page, transactionFromApi);

  return {
    ...pending,
    items: pending.items.filter(
      (transaction) => !isRefinersHalfOfPay(transaction) && !isParkHalfOfCost(transaction),
    ),
  };
}

export async function getReturnsPage(
  project: ProjectId,
  page: number,
  filter: ReturnsFilter,
  signal?: AbortSignal,
): Promise<Page<ShipmentReturn>> {
  const result = await apiClient.GET("/api/v1/settlement-returns/", {
    params: {
      query: {
        project: Number(project),
        page,
        page_size: PAGE_SIZE,
        ...(filter === "waiting" ? { awaiting_action: true } : {}),
        ...(filter === "costsNotReturned"
          ? { costs_not_returned: true, return_entered: false }
          : {}),
      },
    },
    signal,
  });

  return toPage(unwrap(result), page, listedReturnFromApi);
}

export async function getShipmentReturn(
  project: ProjectId,
  settlement: string,
  shipment: string,
  signal: AbortSignal,
): Promise<ShipmentReturn | undefined> {
  if (!isRecordId(settlement)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/settlements/{id}/", {
    params: { path: { id: Number(settlement) } },
    signal,
  });

  if (result.response.status === 404) {
    return undefined;
  }

  const found = unwrap(result);

  return String(found.project) === project
    ? shipmentReturnsFromApi(found).find((entry) => entry.shipment === shipment)
    : undefined;
}

export async function approveTransaction(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.POST("/api/v1/cash-transactions/{id}/approve/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function rejectTransaction(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.POST("/api/v1/cash-transactions/{id}/reject/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function saveReturn(
  settlement: string,
  shipment: string,
  values: ReturnValues,
): Promise<SaveResult<keyof ReturnValues>> {
  if (!isRecordId(settlement) || !isRecordId(shipment)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH(
    "/api/v1/settlements/{settlement_pk}/shipments/{shipment_pk}/return/",
    {
      params: { path: { settlement_pk: Number(settlement), shipment_pk: Number(shipment) } },
      body: returnToApi(values),
    },
  );

  return saveOutcome(response, error, returnErrorsFromApi);
}

export async function getPendingTransaction(
  project: ProjectId,
  id: string,
  signal: AbortSignal,
): Promise<CashTransaction | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/cash-transactions/{id}/", {
    params: { path: { id: Number(id) } },
    signal,
  });

  if (result.response.status === 404) {
    return undefined;
  }

  const transaction = transactionFromApi(unwrap(result));

  return transaction.project === project && transaction.status === "pending"
    ? transaction
    : undefined;
}

function statementQuery(project: ProjectId, category: string, period: Period) {
  return {
    category,
    project: Number(project),
    date__gte: period.from,
    date__lte: period.to,
  };
}

export async function getCategoryStatement(
  project: ProjectId,
  category: string,
  period: Period,
  signal: AbortSignal,
): Promise<CategoryStatement | undefined> {
  const result = await apiClient.GET("/api/v1/accounting/category-statement/", {
    params: { query: statementQuery(project, category, period) },
    signal,
  });

  return result.response.status === 400 ? undefined : categoryStatementFromApi(unwrap(result));
}

export async function getCategoryStatementPdf(
  project: ProjectId,
  category: string,
  period: Period,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/accounting/category-statement/pdf/", {
    params: {
      query: { ...statementQuery(project, category, period), format: "pdf", lang: language },
    },
    parseAs: "blob",
  });

  return pdfFile(data, response, fallbackName);
}

export async function getCostsNotReturnedPdf(
  project: ProjectId,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/settlement-returns/pdf/", {
    params: {
      query: {
        project: Number(project),
        costs_not_returned: true,
        return_entered: false,
        format: "pdf",
        lang: language,
      },
    },
    parseAs: "blob",
  });

  return pdfFile(data, response, fallbackName);
}

function pdfFile(
  data: Blob | undefined,
  response: Response,
  fallbackName: string,
): PdfFile | undefined {
  return data === undefined
    ? undefined
    : {
        file: data,
        fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
      };
}
