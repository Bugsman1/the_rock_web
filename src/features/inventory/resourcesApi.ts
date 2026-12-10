import {
  apiClient,
  deleteResult,
  idempotent,
  notFound,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { fetchAllPages, MAX_PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import {
  resourceChangeErrorsFromApi,
  resourceChangeFromApi,
  resourceChangeToApi,
  resourceErrorsFromApi,
  resourceFromApi,
  resourceToApi,
  supplierIncreaseErrorsFromApi,
  supplierIncreaseToApi,
} from "./resources";
import { purchasePaymentErrorsFromApi, purchasePaymentToApi } from "./resourcePurchases";
import type { PurchasePaymentValues } from "./resourcePurchases";
import type {
  Resource,
  ResourceChange,
  ResourceChangeType,
  ResourceChangeValues,
  ResourceValues,
} from "./resources";

export async function getResources(project?: ProjectId): Promise<readonly Resource[]> {
  const resources = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/resources/", {
        params: {
          query: {
            ordering: "name",
            page,
            page_size: MAX_PAGE_SIZE,
            ...(project === undefined ? {} : { project: Number(project) }),
          },
        },
      }),
    ),
  );

  return resources.map(resourceFromApi);
}

export async function getResource(id: string): Promise<Resource | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/resources/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : resourceFromApi(unwrap(result));
}

type SavedResource =
  { ok: true; id: string } | Extract<SaveResult<keyof ResourceValues>, { ok: false }>;

export async function createResource(values: ResourceValues): Promise<SavedResource> {
  const { data, response, error } = await apiClient.POST("/api/v1/resources/", {
    body: resourceToApi(values),
  });

  if (data !== undefined) {
    return { ok: true, id: String(data.id) };
  }

  const outcome = saveOutcome(response, error, resourceErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function changeResourceQuantity(
  id: string,
  type: ResourceChangeType,
  values: ResourceChangeValues,
  key: string,
): Promise<SaveResult<keyof ResourceChangeValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  if (type === "increase" && values.fromSupplier) {
    const { response, error } = await apiClient.POST("/api/v1/supplier-deliveries/", {
      params: idempotent(key),
      body: supplierIncreaseToApi(id, values),
    });

    return saveOutcome(response, error, supplierIncreaseErrorsFromApi);
  }

  const request = {
    params: { path: { id: Number(id) }, ...idempotent(key) },
    body: resourceChangeToApi(type, values),
  };
  const { response, error } =
    type === "increase"
      ? await apiClient.POST("/api/v1/resources/{id}/increase/", request)
      : await apiClient.POST("/api/v1/resources/{id}/decrease/", request);

  return saveOutcome(response, error, resourceChangeErrorsFromApi);
}

export async function getResourceHistory(
  resourceId: string,
  page: number,
): Promise<Page<ResourceChange>> {
  if (!isRecordId(resourceId)) {
    return notFound();
  }

  const result = await apiClient.GET("/api/v1/resource-history/", {
    params: { query: { resource: Number(resourceId), ordering: "-created_at", page } },
  });

  return toPage(unwrap(result), page, resourceChangeFromApi);
}

export async function getUnpaidPurchases(resourceId: string): Promise<readonly ResourceChange[]> {
  if (!isRecordId(resourceId)) {
    return [];
  }

  const purchases = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/resources/{id}/increases/", {
        params: { path: { id: Number(resourceId) }, query: { page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return purchases.map(resourceChangeFromApi);
}

export async function payPurchase(
  resourceId: string,
  purchase: ResourceChange,
  values: PurchasePaymentValues,
  key: string,
): Promise<SaveResult<keyof PurchasePaymentValues>> {
  if (!isRecordId(resourceId) || !isRecordId(purchase.id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.POST(
    "/api/v1/resources/{id}/increases/{entry_id}/pay/",
    {
      params: {
        path: { id: Number(resourceId), entry_id: purchase.id },
        ...idempotent(key),
      },
      body: purchasePaymentToApi(purchase, values),
    },
  );

  return saveOutcome(response, error, purchasePaymentErrorsFromApi);
}

export async function deleteResource(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/resources/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
