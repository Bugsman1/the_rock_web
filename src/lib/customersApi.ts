import { apiClient, saveFailed, saveOutcome, unwrap } from "./api/client";
import type { SaveResult } from "./api/client";
import { MAX_PAGE_SIZE, PAGE_SIZE, toPage } from "./api/pagination";
import type { Page } from "./api/pagination";
import { customerErrorsFromApi, customerFromApi, customerToApi, isPhoneTaken } from "./customers";
import type { Customer, CustomerValues } from "./customers";
import { formatPhone, phoneToApi } from "./phone";
import type { ProjectId } from "./projects";

const NUMERIC_ID = /^\d+$/;

type SaveCustomerResult = SaveResult<keyof CustomerValues>;

export async function getCustomerPage(
  search: string,
  page: number,
  pageSize: number = PAGE_SIZE,
  project?: ProjectId,
): Promise<Page<Customer>> {
  const result = await apiClient.GET("/api/v1/customers/", {
    params: {
      query: {
        ordering: "-created_at",
        page,
        page_size: pageSize,
        ...(project === undefined ? {} : { project: Number(project) }),
        ...(search.trim() === "" ? {} : { search: search.trim() }),
      },
    },
  });

  return toPage(unwrap(result), page, customerFromApi, pageSize);
}

export async function getCustomer(id: string): Promise<Customer | undefined> {
  if (!NUMERIC_ID.test(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/customers/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : customerFromApi(unwrap(result));
}

async function searchCustomers(search: string, project: ProjectId): Promise<readonly Customer[]> {
  const result = await apiClient.GET("/api/v1/customers/", {
    params: { query: { search, project: Number(project), page_size: MAX_PAGE_SIZE } },
  });

  return unwrap(result).results.map(customerFromApi);
}

export async function getCustomersWithPhone(
  phone: string,
  project: ProjectId,
): Promise<readonly Customer[]> {
  const [saved, savedWithSpaces] = await Promise.all([
    searchCustomers(phoneToApi(phone), project),
    searchCustomers(formatPhone(phone), project),
  ]);
  const found = new Map([...saved, ...savedWithSpaces].map((customer) => [customer.id, customer]));

  return [...found.values()];
}

async function phoneTakenError(
  project: ProjectId,
  values: CustomerValues,
  phoneTaken: string,
  exceptId?: string,
): Promise<SaveCustomerResult | undefined> {
  return isPhoneTaken(await getCustomersWithPhone(values.phone, project), values.phone, exceptId)
    ? { ok: false, fieldErrors: { phone: phoneTaken }, failed: false }
    : undefined;
}

export async function createCustomer(
  project: ProjectId,
  values: CustomerValues,
  phoneTaken: string,
): Promise<SaveCustomerResult> {
  const taken = await phoneTakenError(project, values, phoneTaken);

  if (taken !== undefined) {
    return taken;
  }

  const { response, error } = await apiClient.POST("/api/v1/customers/", {
    body: { ...customerToApi(values), project: Number(project) },
  });

  return saveOutcome(response, error, customerErrorsFromApi);
}

export async function updateCustomer(
  customer: Customer,
  values: CustomerValues,
  phoneTaken: string,
): Promise<SaveCustomerResult> {
  if (!NUMERIC_ID.test(customer.id)) {
    return saveFailed;
  }

  const taken = await phoneTakenError(customer.project, values, phoneTaken, customer.id);

  if (taken !== undefined) {
    return taken;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/customers/{id}/", {
    params: { path: { id: Number(customer.id) } },
    body: customerToApi(values),
  });

  return saveOutcome(response, error, customerErrorsFromApi);
}
