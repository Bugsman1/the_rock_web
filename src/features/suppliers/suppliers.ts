import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { fromDecimal } from "@/lib/format";
import { formatPhone, isValidPhone, phoneToApi } from "@/lib/phone";
import { rowOfProject } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import { kindNamed } from "@/lib/resourceKinds";
import type { ResourceKind } from "@/lib/resourceKinds";

const NAME_MAX_LENGTH = 150;
const NOTE_MAX_LENGTH = 500;

export type SuppliedResource = {
  id: string;
  kind: ResourceKind | undefined;
  name: string;
  projectId: string;
  projectName: string;
};

export type Supplier = {
  id: string;
  name: string;
  phone: string;
  notes: string;
  paid: number;
  delivered: number;
  balance: number;
  resources: readonly SuppliedResource[];
};

export const balanceStatuses = ["advance", "owed", "settled"] as const;

export type BalanceStatus = (typeof balanceStatuses)[number];

export function isBalanceStatus(value: string): value is BalanceStatus {
  return balanceStatuses.some((status) => status === value);
}

export function balanceStatusOf(balance: number): BalanceStatus {
  if (balance > 0) return "advance";
  if (balance < 0) return "owed";

  return "settled";
}

export function createSupplierSchema(messages: { required: string; phoneInvalid: string }) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(NAME_MAX_LENGTH),
    phone: z
      .string()
      .trim()
      .refine((value) => value === "" || isValidPhone(value), messages.phoneInvalid),
    notes: z.string().trim().max(NOTE_MAX_LENGTH),
    resources: z.array(z.string()).optional(),
  });
}

export type SupplierValues = z.infer<ReturnType<typeof createSupplierSchema>>;

const supplierFields: readonly (keyof SupplierValues)[] = ["name", "phone", "notes", "resources"];

export function isSupplierField(value: string): value is keyof SupplierValues {
  return supplierFields.some((field) => field === value);
}

function suppliedResourceFromApi(resource: unknown): SuppliedResource[] {
  if (
    typeof resource !== "object" ||
    resource === null ||
    !("id" in resource) ||
    !("name" in resource) ||
    !("project" in resource) ||
    !("project_name" in resource)
  ) {
    return [];
  }

  const { id, name, project, project_name: projectName } = resource;

  return typeof id === "number" &&
    typeof name === "string" &&
    typeof project === "number" &&
    typeof projectName === "string"
    ? [{ id: String(id), kind: kindNamed(name), name, projectId: String(project), projectName }]
    : [];
}

export function resourceChoiceFromApi(resource: ApiSchema<"Resource">): SuppliedResource {
  return {
    id: String(resource.id),
    kind: kindNamed(resource.name),
    name: resource.name,
    projectId: String(resource.project),
    projectName: resource.project_name,
  };
}

type ApiSupplier = Omit<ApiSchema<"Supplier">, "resources"> & {
  resources?: readonly unknown[];
};

export function supplierFromApi(supplier: ApiSupplier): Supplier {
  const phone = supplier.phone ?? "";

  return {
    id: String(supplier.id),
    name: supplier.name,
    phone: phone === "" ? "" : formatPhone(phone),
    notes: supplier.notes ?? "",
    paid: fromDecimal(supplier.paid_amount),
    delivered: fromDecimal(supplier.delivered_amount),
    balance: fromDecimal(supplier.balance),
    resources: (supplier.resources ?? []).flatMap(suppliedResourceFromApi),
  };
}

export function supplierToApi(values: SupplierValues) {
  return {
    name: values.name,
    phone: values.phone === "" ? "" : phoneToApi(values.phone),
    notes: values.notes,
    ...(values.resources === undefined ? {} : { resources: values.resources.map(Number) }),
  };
}

export function supplierErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof SupplierValues> {
  return {
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.phone === undefined ? {} : { phone: errors.phone }),
    ...(errors.notes === undefined ? {} : { notes: errors.notes }),
    ...(errors.resources === undefined ? {} : { resources: errors.resources }),
  };
}

export type SuppliersSummary = {
  suppliers: number;
  paid: number;
  delivered: number;
  owed: number;
  advance: number;
};

type ProjectSuppliersSummary = SuppliersSummary & { project: ProjectId };

const noSuppliers: SuppliersSummary = { suppliers: 0, paid: 0, delivered: 0, owed: 0, advance: 0 };

export function supplierSummaryFromApi(
  rows: readonly ApiSchema<"ProjectSuppliersSummary">[],
): readonly ProjectSuppliersSummary[] {
  return rows.map((row) => ({
    project: String(row.project),
    suppliers: row.supplier_count,
    paid: fromDecimal(row.paid_amount),
    delivered: fromDecimal(row.delivered_amount),
    owed: fromDecimal(row.owed_amount),
    advance: fromDecimal(row.advance_amount),
  }));
}

export function suppliersOf(
  rows: readonly ProjectSuppliersSummary[],
  project: ProjectId,
): SuppliersSummary {
  return rowOfProject(rows, project) ?? noSuppliers;
}
