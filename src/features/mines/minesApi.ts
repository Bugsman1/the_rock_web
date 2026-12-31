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
  mineErrorsFromApi,
  mineFromApi,
  mineStatementFromApi,
  mineToApi,
  mineTransactionToApi,
} from "./mines";
import type { Mine, MineValues } from "./mines";

export async function getMines(): Promise<readonly Mine[]> {
  const mines = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/mines/", {
        params: { query: { page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return mines.map(mineFromApi);
}

export async function getMine(id: string): Promise<Mine | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/mines/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : mineFromApi(unwrap(result));
}

export async function getMineStatement(
  id: string,
  range: StatementRange,
): Promise<AccountStatement> {
  const result = await apiClient.GET("/api/v1/mines/{id}/statement/", {
    params: { path: { id: Number(id) }, query: statementRangeToApi(range) },
  });

  const statement = mineStatementFromApi(unwrap(result));
  const transactions = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/mine-transactions/", {
        params: { query: { mine: Number(id), page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return withProjects(statement, transactions);
}

export async function getMineStatementPdf(
  id: string,
  range: StatementRange,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const { data, response } = await apiClient.GET("/api/v1/mines/{id}/statement/pdf/", {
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

export async function createMine(
  values: MineValues,
  key: string,
): Promise<SaveResult<keyof MineValues>> {
  const { response, error } = await apiClient.POST("/api/v1/mines/", {
    params: idempotent(key),
    body: mineToApi(values),
  });

  return saveOutcome(response, error, mineErrorsFromApi);
}

export async function updateMine(
  id: string,
  values: MineValues,
): Promise<SaveResult<keyof MineValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/mines/{id}/", {
    params: { path: { id: Number(id) } },
    body: mineToApi(values),
  });

  return saveOutcome(response, error, mineErrorsFromApi);
}

export async function deleteMine(id: string): Promise<DeleteResult> {
  if (!isRecordId(id)) {
    return { ok: false, reason: undefined };
  }

  const { response, error } = await apiClient.DELETE("/api/v1/mines/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getMineCategories(): Promise<readonly AccountCategory[]> {
  const categories = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/mine-categories/", {
        params: { query: { page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return categories.map(accountCategoryFromApi);
}

export async function createMineCategory(
  values: CustomCategoryValues,
  key: string,
): Promise<SavedCategory<AccountCategory>> {
  const { data, response, error } = await apiClient.POST("/api/v1/mine-categories/", {
    params: idempotent(key),
    body: customCategoryToApi(values),
  });

  if (data !== undefined) {
    return { ok: true, category: accountCategoryFromApi(data) };
  }

  const outcome = saveOutcome(response, error, customCategoryErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function createMineTransaction(
  mine: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof AccountTransactionValues>> {
  const { response, error } = await apiClient.POST("/api/v1/mine-transactions/", {
    params: idempotent(key),
    body: mineTransactionToApi(mine, values, at),
  });

  return saveOutcome(response, error, accountTransactionErrorsFromApi);
}

export async function updateMineTransaction(
  mine: string,
  id: string,
  values: AccountTransactionValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof AccountTransactionValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/mine-transactions/{id}/", {
    params: { path: { id: Number(id) } },
    body: mineTransactionToApi(mine, values, at),
  });

  return saveOutcome(response, error, accountTransactionErrorsFromApi);
}

export async function deleteMineTransaction(id: string): Promise<DeleteResult> {
  if (!isRecordId(id)) {
    return { ok: false, reason: undefined };
  }

  const { response, error } = await apiClient.DELETE("/api/v1/mine-transactions/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
