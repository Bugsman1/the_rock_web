import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import { statementRangeToApi } from "@/lib/accountStatement";
import type { StatementRange } from "@/lib/accountStatement";
import { apiClient, attachmentFileName, idempotent, saveOutcome, unwrap } from "@/lib/api/client";
import type { SaveResult } from "@/lib/api/client";
import { customerStatementFromApi } from "./customerStatement";
import type { CustomerStatement } from "./customerStatement";
import {
  debtBalancesFromApi,
  debtHistoryFromApi,
  lossesFromApi,
  newDebtErrorsFromApi,
  newDebtToApi,
  paymentErrorsFromApi,
  paymentToApi,
} from "./debts";
import type {
  CustomerLosses,
  DebtBalance,
  DebtHistoryEntry,
  NewDebtValues,
  PaymentValues,
} from "./debts";

export async function getDebtBalances(customerId: string): Promise<readonly DebtBalance[]> {
  const balances = unwrap(
    await apiClient.GET("/api/v1/customer-debts/balances/", {
      params: { query: { customer: Number(customerId) } },
    }),
  );

  return debtBalancesFromApi(balances);
}

export async function getDebtHistory(
  customerId: string,
  project: string,
): Promise<readonly DebtHistoryEntry[]> {
  const history = unwrap(
    await apiClient.GET("/api/v1/customer-debts/history/", {
      params: { query: { customer: Number(customerId), project: Number(project) } },
    }),
  );

  return history.map(debtHistoryFromApi);
}

export async function addCustomerDebt(
  customerId: string,
  values: NewDebtValues,
  key: string,
): Promise<SaveResult<keyof NewDebtValues>> {
  const { response, error } = await apiClient.POST("/api/v1/customer-debts/", {
    params: idempotent(key),
    body: newDebtToApi(customerId, values),
  });

  return saveOutcome(response, error, newDebtErrorsFromApi);
}

export async function payDebt(
  customerId: string,
  project: string,
  values: PaymentValues,
  key: string,
): Promise<SaveResult<keyof PaymentValues>> {
  const { response, error } = await apiClient.POST("/api/v1/debt-payments/", {
    params: idempotent(key),
    body: paymentToApi(customerId, project, values),
  });

  return saveOutcome(response, error, paymentErrorsFromApi);
}

export async function getCustomerLosses(customerId: string): Promise<CustomerLosses> {
  const result = await apiClient.GET("/api/v1/customers/{id}/losses/", {
    params: { path: { id: Number(customerId) } },
  });

  return lossesFromApi(unwrap(result));
}

export async function getCustomerStatement(
  customerId: string,
  range: StatementRange,
): Promise<CustomerStatement> {
  const result = await apiClient.GET("/api/v1/customers/{id}/statement/", {
    params: { path: { id: Number(customerId) }, query: statementRangeToApi(range) },
  });

  return customerStatementFromApi(unwrap(result));
}

export async function getCustomerStatementPdf(
  customerId: string,
  range: StatementRange,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/customers/{id}/statement/pdf/", {
    params: {
      path: { id: Number(customerId) },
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
