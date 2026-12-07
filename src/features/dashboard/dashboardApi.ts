import type { PdfFile } from "@/components/ui/PdfPreview";
import type { Locale } from "@/i18n/locales";
import { apiClient, attachmentFileName, unwrap } from "@/lib/api/client";
import type { ApiSchema } from "@/lib/api/client";
import type { ProjectId } from "@/lib/projects";

export async function getToday(): Promise<ApiSchema<"Today">> {
  return unwrap(await apiClient.GET("/api/v1/dashboard/today/"));
}

export async function getAttention(project: ProjectId): Promise<ApiSchema<"Attention">> {
  return unwrap(
    await apiClient.GET("/api/v1/dashboard/attention/", {
      params: { query: { project: Number(project) } },
    }),
  );
}

export async function getTodayReport(
  project: ProjectId,
  language: Locale,
  fallbackName: string,
): Promise<PdfFile | undefined> {
  const { data, response } = await apiClient.GET("/api/v1/dashboard/today/pdf/", {
    params: { query: { format: "pdf", lang: language, project: Number(project) } },
    parseAs: "blob",
  });

  return data === undefined
    ? undefined
    : {
        file: data,
        fileName: attachmentFileName(response.headers.get("Content-Disposition")) ?? fallbackName,
      };
}
