import {
  apiClient,
  deleteResult,
  idempotent,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { fetchAllPages, MAX_PAGE_SIZE, PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import {
  reportDeliveryFromApi,
  reportScheduleErrorsFromApi,
  reportScheduleFromApi,
  reportScheduleToApi,
} from "./reportSchedules";
import type { ReportDelivery, ReportSchedule, ReportScheduleValues } from "./reportSchedules";

export async function getReportSchedules(): Promise<readonly ReportSchedule[]> {
  const schedules = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/report-schedules/", {
        params: { query: { ordering: "send_time", page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return schedules.map(reportScheduleFromApi);
}

export async function getReportDeliveryPage(page: number): Promise<Page<ReportDelivery>> {
  const result = await apiClient.GET("/api/v1/report-deliveries/", {
    params: { query: { page, page_size: PAGE_SIZE } },
  });

  return toPage(unwrap(result), page, reportDeliveryFromApi);
}

export async function createReportSchedule(
  values: ReportScheduleValues,
  key: string,
): Promise<SaveResult<keyof ReportScheduleValues>> {
  const { data, response, error } = await apiClient.POST("/api/v1/report-schedules/", {
    params: idempotent(key),
    body: reportScheduleToApi(values),
  });

  if (data !== undefined) {
    return { ok: true };
  }

  const outcome = saveOutcome(response, error, reportScheduleErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function updateReportSchedule(
  id: string,
  values: ReportScheduleValues,
): Promise<SaveResult<keyof ReportScheduleValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/report-schedules/{id}/", {
    params: { path: { id: Number(id) } },
    body: reportScheduleToApi(values),
  });

  return saveOutcome(response, error, reportScheduleErrorsFromApi);
}

export async function deleteReportSchedule(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/report-schedules/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function sendReportSchedule(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.POST("/api/v1/report-schedules/{id}/send/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
