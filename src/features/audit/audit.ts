import type { ApiSchema } from "@/lib/api/client";
import { parsePageNumber } from "@/lib/api/pagination";
import { isIsoDate } from "@/lib/datetime";
import type { FilterState } from "@/lib/filters";
import type { IsoTimestamp } from "@/lib/format";
import { displayName } from "@/lib/profile";
import { isRecordId } from "@/lib/projects";

export const auditActions = ["create", "update", "delete"] as const;

export type AuditAction = (typeof auditActions)[number];

export function isAuditAction(value: string): value is AuditAction {
  return auditActions.some((action) => action === value);
}

export type AuditChange = {
  label: string;
  before: string;
  after: string;
};

export type AuditEntry = {
  id: string;
  at: IsoTimestamp;
  action: AuditAction;
  itemType: string;
  itemName: string;
  description: string;
  projectName: string;
  userName: string;
  changes: readonly AuditChange[];
};

export type AuditChoice = { value: string; label: string };

export type AuditFilter = {
  search: string;
  action: AuditAction | undefined;
  model: string;
  user: string;
  project: string;
  from: string;
  to: string;
};

export type AuditQuery = AuditFilter & { page: number; entry: string };

const MODEL_NAME = /^[A-Za-z][A-Za-z0-9]*$/;

function textOrEmpty(value: string | null | undefined): string {
  return value ?? "";
}

export function auditEntryFromApi(entry: ApiSchema<"AuditLog">): AuditEntry {
  return {
    id: String(entry.id),
    at: entry.timestamp,
    action: entry.action,
    itemType: entry.item_type,
    itemName: entry.item_name,
    description: entry.description,
    projectName: textOrEmpty(entry.project_name),
    userName: entry.user_name,
    changes: entry.changes.map((change) => ({
      label: change.label,
      before: textOrEmpty(change.before),
      after: textOrEmpty(change.after),
    })),
  };
}

export function auditedModelFromApi(model: ApiSchema<"AuditedModel">): AuditChoice {
  return { value: model.model, label: model.model_name };
}

export function auditUserFromApi(user: ApiSchema<"User">): AuditChoice {
  return {
    value: String(user.id),
    label: displayName({ full_name: textOrEmpty(user.full_name), phone: user.phone }),
  };
}

function recordIdOr(value: string | null): string {
  return value !== null && isRecordId(value) ? value : "";
}

function dateOr(value: string | null): string {
  return value !== null && isIsoDate(value) ? value : "";
}

export function auditQueryFromParams(params: URLSearchParams): AuditQuery {
  const action = params.get("action") ?? "";
  const model = params.get("model") ?? "";

  return {
    search: (params.get("q") ?? "").trim(),
    action: isAuditAction(action) ? action : undefined,
    model: MODEL_NAME.test(model) ? model : "",
    user: recordIdOr(params.get("user")),
    project: recordIdOr(params.get("project")),
    from: dateOr(params.get("from")),
    to: dateOr(params.get("to")),
    page: parsePageNumber(params.get("page")),
    entry: recordIdOr(params.get("entry")),
  };
}

export function auditQueryParams(query: AuditFilter & { page?: number; entry?: string }) {
  const params = new URLSearchParams();
  const values: readonly (readonly [string, string | undefined])[] = [
    ["q", query.search],
    ["action", query.action],
    ["model", query.model],
    ["user", query.user],
    ["project", query.project],
    ["from", query.from],
    ["to", query.to],
    ["page", query.page !== undefined && query.page > 1 ? String(query.page) : undefined],
    ["entry", query.entry],
  ];

  for (const [name, value] of values) {
    if (value !== undefined && value !== "") params.set(name, value);
  }

  return params;
}

export function auditFilterState(filter: AuditFilter): FilterState {
  const chosen = (value: string | undefined) =>
    value === undefined || value === "" ? [] : [value];

  return {
    selection: {
      action: chosen(filter.action),
      model: chosen(filter.model),
      user: chosen(filter.user),
      project: chosen(filter.project),
    },
    client: "",
    from: filter.from,
    to: filter.to,
  };
}

export function auditFilterFromState(search: string, state: FilterState): AuditFilter {
  return auditQueryFromParams(
    new URLSearchParams({
      q: search,
      action: state.selection.action?.[0] ?? "",
      model: state.selection.model?.[0] ?? "",
      user: state.selection.user?.[0] ?? "",
      project: state.selection.project?.[0] ?? "",
      from: state.from,
      to: state.to,
    }),
  );
}

export function isAuditFiltered(filter: AuditFilter): boolean {
  return (
    filter.search !== "" ||
    filter.action !== undefined ||
    [filter.model, filter.user, filter.project, filter.from, filter.to].some(
      (value) => value !== "",
    )
  );
}
