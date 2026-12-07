import { parsePageNumber } from "@/lib/api/pagination";
import { cashStatuses } from "@/lib/cashTransactions";
import type { CashStatus, TransactionType } from "@/lib/cashTransactions";
import { isIsoDate } from "@/lib/datetime";
import type { FilterState } from "@/lib/filters";
import { isRecordId } from "@/lib/projects";

export const movementTypes = ["income", "expense"] as const satisfies readonly TransactionType[];

export type DailyCashFilter = {
  search: string;
  type: TransactionType | undefined;
  status: CashStatus | undefined;
  from: string;
  to: string;
};

export type DailyCashDrawer =
  { kind: "new" } | { kind: "edit"; id: string } | { kind: "delete"; id: string };

export type DailyCashQuery = DailyCashFilter & {
  page: number;
  drawer: DailyCashDrawer | undefined;
};

function typeOf(value: string | null): TransactionType | undefined {
  return movementTypes.find((type) => type === value);
}

function statusOf(value: string | null): CashStatus | undefined {
  return cashStatuses.find((status) => status === value);
}

function dateOrEmpty(value: string | null): string {
  return value !== null && isIsoDate(value) ? value : "";
}

function drawerOf(params: URLSearchParams): DailyCashDrawer | undefined {
  const edit = params.get("edit") ?? "";
  const remove = params.get("delete") ?? "";

  if (params.get("new") === "1") return { kind: "new" };
  if (isRecordId(edit)) return { kind: "edit", id: edit };
  if (isRecordId(remove)) return { kind: "delete", id: remove };

  return undefined;
}

export function dailyCashQueryFromParams(params: URLSearchParams): DailyCashQuery {
  return {
    search: (params.get("q") ?? "").trim(),
    type: typeOf(params.get("type")),
    status: statusOf(params.get("status")),
    from: dateOrEmpty(params.get("from")),
    to: dateOrEmpty(params.get("to")),
    page: parsePageNumber(params.get("page")),
    drawer: drawerOf(params),
  };
}

function drawerParams(drawer: DailyCashDrawer | undefined): readonly (readonly [string, string])[] {
  if (drawer === undefined) return [];
  if (drawer.kind === "new") return [["new", "1"]];

  return [[drawer.kind, drawer.id]];
}

export function dailyCashQueryParams(
  query: DailyCashFilter & { page?: number; drawer?: DailyCashDrawer | undefined },
): URLSearchParams {
  const params = new URLSearchParams();
  const values: readonly (readonly [string, string | undefined])[] = [
    ["q", query.search],
    ["type", query.type],
    ["status", query.status],
    ["from", query.from],
    ["to", query.to],
    ["page", query.page !== undefined && query.page > 1 ? String(query.page) : undefined],
    ...drawerParams(query.drawer),
  ];

  for (const [name, value] of values) {
    if (value !== undefined && value !== "") params.set(name, value);
  }

  return params;
}

export function dailyCashFilterState(filter: DailyCashFilter): FilterState {
  const chosen = (value: string | undefined) => (value === undefined ? [] : [value]);

  return {
    selection: { type: chosen(filter.type), status: chosen(filter.status) },
    client: "",
    from: filter.from,
    to: filter.to,
  };
}

export function dailyCashFilterFromState(search: string, state: FilterState): DailyCashFilter {
  return {
    search,
    type: typeOf(state.selection.type?.[0] ?? null),
    status: statusOf(state.selection.status?.[0] ?? null),
    from: dateOrEmpty(state.from),
    to: dateOrEmpty(state.to),
  };
}

export function isDailyCashFiltered(filter: DailyCashFilter): boolean {
  return (
    filter.search !== "" ||
    filter.type !== undefined ||
    filter.status !== undefined ||
    filter.from !== "" ||
    filter.to !== ""
  );
}
