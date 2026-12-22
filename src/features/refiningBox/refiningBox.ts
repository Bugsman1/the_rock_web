import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { parsePageNumber } from "@/lib/api/pagination";
import { fromDecimal, toDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { Project, ProjectId } from "@/lib/projects";

export type BoxChangeType = ApiSchema<"RefiningBoxHistoryChangeTypeEnum">;

export type BoxMovement = {
  id: string;
  at: IsoTimestamp;
  type: BoxChangeType;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  shipmentNumber: string | undefined;
  grindingSequence: number | undefined;
  note: string;
  byName: string;
};

export function boxMovementFromApi(entry: ApiSchema<"RefiningBoxHistory">): BoxMovement {
  return {
    id: String(entry.id),
    at: entry.created_at,
    type: entry.change_type,
    quantity: fromDecimal(entry.quantity),
    quantityBefore: fromDecimal(entry.quantity_before),
    quantityAfter: fromDecimal(entry.quantity_after),
    shipmentNumber: entry.shipment_number ?? undefined,
    grindingSequence: entry.grinding_sequence ?? undefined,
    note: entry.note,
    byName: entry.created_by_name ?? "",
  };
}

export type ProjectBox = {
  project: ProjectId;
  projectName: string;
  quantity: number;
};

export function projectBoxesOf(
  projects: readonly Project[],
  boxes: readonly ApiSchema<"RefiningBox">[],
): readonly ProjectBox[] {
  return projects.map((project) => {
    const box = boxes.find((candidate) => String(candidate.project) === project.id);

    return {
      project: project.id,
      projectName: project.name,
      quantity: box === undefined ? 0 : fromDecimal(box.quantity),
    };
  });
}

export type BoxQuery = {
  page: number;
  funding: boolean;
};

export function boxQueryFromParams(params: URLSearchParams): BoxQuery {
  return { page: parsePageNumber(params.get("page")), funding: params.get("fund") === "1" };
}

export function boxQueryParams({ page, funding }: BoxQuery): URLSearchParams {
  const params = new URLSearchParams();

  if (page > 1) params.set("page", String(page));
  if (funding) params.set("fund", "1");

  return params;
}

export function createFundSchema(messages: { quantityInvalid: string }) {
  return z.object({
    quantity: z.number({ error: messages.quantityInvalid }).positive(messages.quantityInvalid),
    note: z.string().trim(),
  });
}

export type FundValues = z.infer<ReturnType<typeof createFundSchema>>;

export function fundToApi(project: ProjectId, values: FundValues) {
  return { project: Number(project), quantity: toDecimal(values.quantity), note: values.note };
}

export function fundErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof FundValues> {
  const quantity = errors.quantity ?? errors.project ?? errors.non_field_errors;

  return {
    ...(quantity === undefined ? {} : { quantity }),
    ...(errors.note === undefined ? {} : { note: errors.note }),
  };
}
