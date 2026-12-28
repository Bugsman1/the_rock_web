import {
  apiClient,
  attachmentFileName,
  backendFieldErrors,
  deleteResult,
  idempotent,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { fetchAllPages, MAX_PAGE_SIZE, PAGE_SIZE, toPage } from "@/lib/api/pagination";
import type { Page } from "@/lib/api/pagination";
import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import type { IsoTimestamp } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import {
  accountEntryFromApi,
  bulkDeliveryErrorsFromApi,
  deliveryChangesToApi,
  deliveryErrorsFromApi,
  deliveryFromApi,
  INVOICE_MAX_DELIVERIES,
  newDeliveriesToApi,
  paymentErrorsFromApi,
  paymentFromApi,
  paymentToApi,
} from "./supplierAccount";
import type {
  AccountEntry,
  DeliveriesValues,
  DeliveryValues,
  PaymentValues,
  SupplierDelivery,
  SupplierPayment,
} from "./supplierAccount";
import {
  resourceChoiceFromApi,
  supplierErrorsFromApi,
  supplierFromApi,
  supplierSummaryFromApi,
  supplierToApi,
} from "./suppliers";
import type { BalanceStatus, SuppliedResource, Supplier, SupplierValues } from "./suppliers";

export type SupplierListFilter = {
  project: ProjectId;
  search: string;
  status: BalanceStatus | undefined;
};

export async function getSupplierPage(
  { project, search, status }: SupplierListFilter,
  page: number,
): Promise<Page<Supplier>> {
  const result = await apiClient.GET("/api/v1/suppliers/", {
    params: {
      query: {
        ordering: "name",
        page,
        page_size: PAGE_SIZE,
        project: Number(project),
        ...(search === "" ? {} : { search }),
        ...(status === undefined ? {} : { balance_status: status }),
      },
    },
  });

  return toPage(unwrap(result), page, supplierFromApi);
}

export async function getSupplierSummary() {
  return supplierSummaryFromApi(unwrap(await apiClient.GET("/api/v1/suppliers/summary/")));
}

export async function getSupplier(id: string): Promise<Supplier | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/suppliers/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : supplierFromApi(unwrap(result));
}

export async function getSupplierAccount(id: string): Promise<readonly AccountEntry[]> {
  const history = unwrap(
    await apiClient.GET("/api/v1/suppliers/{id}/history/", {
      params: { path: { id: Number(id) } },
    }),
  );

  return history.map(accountEntryFromApi);
}

type SavedSupplier =
  { ok: true; id: string } | Extract<SaveResult<keyof SupplierValues>, { ok: false }>;

export async function createSupplier(values: SupplierValues, key: string): Promise<SavedSupplier> {
  const { data, response, error } = await apiClient.POST("/api/v1/suppliers/", {
    params: idempotent(key),
    body: supplierToApi(values),
  });

  if (data !== undefined) {
    return { ok: true, id: String(data.id) };
  }

  const outcome = saveOutcome(response, error, supplierErrorsFromApi);

  return outcome.ok ? saveFailed : outcome;
}

export async function updateSupplier(
  id: string,
  values: SupplierValues,
): Promise<SaveResult<keyof SupplierValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/suppliers/{id}/", {
    params: { path: { id: Number(id) } },
    body: supplierToApi(values),
  });

  return saveOutcome(response, error, supplierErrorsFromApi);
}

export async function getResourceChoices(
  project?: ProjectId,
): Promise<readonly SuppliedResource[]> {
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

  return resources.map(resourceChoiceFromApi);
}

export async function deleteSupplier(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/suppliers/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getPayment(id: string): Promise<SupplierPayment | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/supplier-payments/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : paymentFromApi(unwrap(result));
}

export async function addPayment(
  supplier: string,
  values: PaymentValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof PaymentValues>> {
  const { response, error } = await apiClient.POST("/api/v1/supplier-payments/", {
    params: idempotent(key),
    body: { ...paymentToApi(values, at), supplier: Number(supplier) },
  });

  return saveOutcome(response, error, paymentErrorsFromApi);
}

export async function updatePayment(
  id: string,
  values: PaymentValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof PaymentValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/supplier-payments/{id}/", {
    params: { path: { id: Number(id) } },
    body: paymentToApi(values, at),
  });

  return saveOutcome(response, error, paymentErrorsFromApi);
}

export async function deletePayment(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/supplier-payments/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getDelivery(id: string): Promise<SupplierDelivery | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/supplier-deliveries/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : deliveryFromApi(unwrap(result));
}

type SavedDeliveries =
  | { ok: true; ids: readonly string[] }
  | (Extract<SaveResult<keyof DeliveryValues>, { ok: false }> & {
      rowErrors: ReturnType<typeof bulkDeliveryErrorsFromApi>["rows"];
    });

/** All the rows are saved, as one batch, or none is. */
export async function addDeliveries(
  supplierId: string,
  values: DeliveriesValues,
  at: IsoTimestamp,
  key: string,
): Promise<SavedDeliveries> {
  const { data, response, error } = await apiClient.POST("/api/v1/supplier-deliveries/bulk/", {
    params: idempotent(key),
    body: newDeliveriesToApi(supplierId, values, at),
  });

  if (data !== undefined) {
    return { ok: true, ids: data.map((delivery) => String(delivery.id)) };
  }

  const outcome = saveOutcome(response, error, deliveryErrorsFromApi);

  if (outcome.ok) return { ...saveFailed, rowErrors: [] };
  if (response.status !== 400) return { ...outcome, rowErrors: [] };

  const { rows, message } = bulkDeliveryErrorsFromApi(error);
  const messages = [outcome.message, message].filter((part) => part !== undefined);
  const inFields = rows.some((row) => Object.keys(row).length > 0);

  return {
    ok: false,
    fieldErrors: outcome.fieldErrors,
    failed: messages.length > 0 || !inFields,
    ...(messages.length === 0 ? {} : { message: messages.join(" ") }),
    rowErrors: rows,
  };
}

/** Every delivery of a batch, even those a period or a project filter leaves out. */
export async function getBatchDeliveryIds(batch: string): Promise<readonly string[] | undefined> {
  const { data } = await apiClient.GET("/api/v1/supplier-deliveries/", {
    params: { query: { batch, page_size: INVOICE_MAX_DELIVERIES } },
  });

  return data?.results.map((delivery) => String(delivery.id));
}

export async function updateDelivery(
  delivery: SupplierDelivery,
  values: DeliveryValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof DeliveryValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/supplier-deliveries/{id}/", {
    params: { path: { id: Number(delivery.id) } },
    body: deliveryChangesToApi(values, at, delivery.isInitial),
  });

  return saveOutcome(response, error, deliveryErrorsFromApi);
}

export async function deleteDelivery(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/supplier-deliveries/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getDeliveryInvoice(
  id: string,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const { data, response } = await apiClient.GET("/api/v1/supplier-deliveries/{id}/invoice/", {
    params: { path: { id: Number(id) }, query: { format: "pdf", lang: language } },
    parseAs: "blob",
  });

  return data === undefined
    ? undefined
    : {
        file: data,
        fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
      };
}

export type InvoiceResult = { ok: true; pdf: PdfFile } | { ok: false; reason: string | undefined };

export async function getDeliveriesInvoice(
  ids: readonly string[],
  language: Locale,
  fallbackName: string,
): Promise<InvoiceResult> {
  const { data, error, response } = await apiClient.GET("/api/v1/supplier-deliveries/invoice/", {
    params: { query: { ids: ids.join(","), format: "pdf", lang: language } },
    parseAs: "blob",
  });

  if (data === undefined) {
    // A refusal is JSON, read as such whatever `parseAs` says.
    const refused = response.status === 400 || response.status === 404;
    const reason = refused ? Object.values(backendFieldErrors(error)).join(" ") : "";

    return { ok: false, reason: reason === "" ? undefined : reason };
  }

  return {
    ok: true,
    pdf: {
      file: data,
      fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
    },
  };
}
