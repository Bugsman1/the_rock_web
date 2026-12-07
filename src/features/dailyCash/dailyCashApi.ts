import { apiClient, deleteResult, idempotent, saveOutcome, unwrap } from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import type { IsoTimestamp } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import {
  dailyBalanceFromApi,
  dailyMovementFromApi,
  spendErrorsFromApi,
  spendToApi,
} from "./dailyCash";
import type { DailyBalance, DailyMovement, SpendValues } from "./dailyCash";
import type { DailyCashFilter } from "./dailyCashQuery";

function textOr(value: string): string | undefined {
  return value === "" ? undefined : value;
}

export async function getDailyBalances(project?: ProjectId): Promise<readonly DailyBalance[]> {
  const result = await apiClient.GET("/api/v1/daily-cash/balance/", {
    params: { query: project === undefined ? {} : { project: Number(project) } },
  });

  return unwrap(result).map(dailyBalanceFromApi);
}

export async function getDailyMovementPage(
  project: ProjectId,
  filter: DailyCashFilter,
  page: number,
): Promise<Page<DailyMovement>> {
  const result = await apiClient.GET("/api/v1/daily-cash/", {
    params: {
      query: {
        page,
        page_size: PAGE_SIZE,
        project: Number(project),
        search: textOr(filter.search),
        transaction_type: filter.type,
        status: filter.status,
        transaction_date__date__gte: textOr(filter.from),
        transaction_date__date__lte: textOr(filter.to),
      },
    },
  });

  return toPage(unwrap(result), page, dailyMovementFromApi);
}

export async function getDailyMovement(id: string): Promise<DailyMovement | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/daily-cash/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : dailyMovementFromApi(unwrap(result));
}

export async function createSpend(
  project: ProjectId,
  values: SpendValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof SpendValues>> {
  const { response, error } = await apiClient.POST("/api/v1/daily-cash/", {
    params: idempotent(key),
    body: spendToApi(project, values, at),
  });

  return saveOutcome(response, error, spendErrorsFromApi);
}

export async function updateSpend(
  spend: DailyMovement,
  values: SpendValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof SpendValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/daily-cash/{id}/", {
    params: { path: { id: Number(spend.id) } },
    body: spendToApi(spend.project, values, at),
  });

  return saveOutcome(response, error, spendErrorsFromApi);
}

export async function deleteSpend(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/daily-cash/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
