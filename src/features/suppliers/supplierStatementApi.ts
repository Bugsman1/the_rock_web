import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import { statementRangeToApi } from "@/lib/accountStatement";
import type { StatementRange } from "@/lib/accountStatement";
import { apiClient, attachmentFileName, unwrap } from "@/lib/api/client";
import { supplierStatementFromApi } from "./supplierStatement";
import type { SupplierStatement } from "./supplierStatement";

export async function getSupplierStatement(
  id: string,
  range: StatementRange,
): Promise<SupplierStatement | undefined> {
  const result = await apiClient.GET("/api/v1/suppliers/{id}/statement/", {
    params: { path: { id: Number(id) }, query: statementRangeToApi(range) },
  });

  return result.response.status === 404 ? undefined : supplierStatementFromApi(unwrap(result));
}

export async function getSupplierStatementPdf(
  id: string,
  range: StatementRange,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/suppliers/{id}/statement/pdf/", {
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
