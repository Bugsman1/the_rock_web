import { apiClient, idempotent, saveOutcome, unwrap } from "@/lib/api/client";
import type { ApiSchema, SaveResult } from "@/lib/api/client";
import { MAX_PAGE_SIZE, PAGE_SIZE, fetchAllPages, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import type { ProjectId } from "@/lib/projects";
import { boxMovementFromApi, fundErrorsFromApi, fundToApi } from "./refiningBox";
import type { BoxMovement, FundValues } from "./refiningBox";

export async function getRefiningBoxes(
  project?: ProjectId,
): Promise<readonly ApiSchema<"RefiningBox">[]> {
  return fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/refining-boxes/", {
        params: {
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            ...(project === undefined ? {} : { project: Number(project) }),
          },
        },
      }),
    ),
  );
}

export async function getBoxMovementPage(
  project: ProjectId,
  page: number,
): Promise<Page<BoxMovement>> {
  const result = await apiClient.GET("/api/v1/refining-box-history/", {
    params: { query: { page, page_size: PAGE_SIZE, box__project: Number(project) } },
  });

  return toPage(unwrap(result), page, boxMovementFromApi);
}

export async function fundBox(
  project: ProjectId,
  values: FundValues,
  key: string,
): Promise<SaveResult<keyof FundValues>> {
  const { response, error } = await apiClient.POST("/api/v1/refining-boxes/fund/", {
    params: idempotent(key),
    body: fundToApi(project, values),
  });

  return saveOutcome(response, error, fundErrorsFromApi);
}
