export const LOGIN_HREF = "/login";

export const DASHBOARD_HREF = "/dashboard";

export function dashboardHref(choice: { project: string; date?: string }): string {
  const search = new URLSearchParams({ project: choice.project });

  if (choice.date !== undefined) search.set("date", choice.date);

  return `${DASHBOARD_HREF}?${search}`;
}

export const SHIPMENTS_HREF = "/shipments";

export function newShipmentHref(project?: string): string {
  const href = `${SHIPMENTS_HREF}/new`;

  return project === undefined ? href : `${href}?${new URLSearchParams({ project })}`;
}

export const MILLING_HREF = "/milling";

export const REFINING_HREF = "/refining";

export const INVENTORY_HREF = "/inventory";

export const CUSTOMERS_HREF = "/customers";

export const SETTLEMENTS_HREF = "/settlements";

export const USERS_HREF = "/users";

export const SETTINGS_HREF = "/settings";

export const SETTINGS_PROFILE_HREF = `${SETTINGS_HREF}/profile`;

export const SETTINGS_LANGUAGE_HREF = `${SETTINGS_HREF}/language`;

export const SETTINGS_PROJECTS_HREF = `${SETTINGS_HREF}/projects`;

export const NEW_PROJECT_HREF = `${SETTINGS_PROJECTS_HREF}/new`;

export const SETTINGS_REPORTS_HREF = `${SETTINGS_HREF}/reports`;

export function isWithinHref(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type ListPageParams = {
  query?: string;
  page?: number;
  create?: boolean;
  edit?: string;
  remove?: string;
};

function listPageHref(base: string, { query, page, create, edit, remove }: ListPageParams): string {
  const search = new URLSearchParams();

  if (query !== undefined && query.trim() !== "") search.set("q", query.trim());
  if (page !== undefined && page > 1) search.set("page", String(page));
  if (create === true) search.set("new", "1");
  if (edit !== undefined) search.set("edit", edit);
  if (remove !== undefined) search.set("delete", remove);

  const queryString = search.toString();

  return queryString === "" ? base : `${base}?${queryString}`;
}

export function settingsReportsHref(params: ListPageParams = {}): string {
  return listPageHref(SETTINGS_REPORTS_HREF, params);
}

export function customersProjectHref(project: string, params: ListPageParams = {}): string {
  return listPageHref(`${CUSTOMERS_HREF}/projects/${project}`, params);
}

export function customerHref(
  customer: string,
  drawer?: { project: string; action?: string } | { addDebt: true },
) {
  const path = `${CUSTOMERS_HREF}/${customer}`;

  if (drawer === undefined) {
    return path;
  }

  if (!("project" in drawer)) {
    return `${path}?new=1`;
  }

  const project = `project=${encodeURIComponent(drawer.project)}`;

  return `${path}?${drawer.action === undefined ? project : `${project}&action=${drawer.action}`}`;
}

export function customerStatementHref(customer: string, params?: URLSearchParams): string {
  return withParams(`${CUSTOMERS_HREF}/${customer}/statement`, params);
}

export const SUPPLIERS_HREF = "/suppliers";

export function suppliersProjectHref(
  project: string,
  { status, ...params }: ListPageParams & { status?: string } = {},
): string {
  const base = `${SUPPLIERS_HREF}/projects/${project}`;
  const [path = base, query] = listPageHref(base, params).split("?");
  const search = new URLSearchParams(query);

  if (status !== undefined && status !== "") search.set("status", status);

  const queryString = search.toString();

  return queryString === "" ? path : `${path}?${queryString}`;
}

export type SupplierDrawer =
  | "edit"
  | "delete"
  | "addPayment"
  | "addDelivery"
  | { payment: string }
  | { deletePayment: string }
  | { delivery: string }
  | { deleteDelivery: string };

export function supplierHref(supplier: string, drawer?: SupplierDrawer): string {
  const href = `${SUPPLIERS_HREF}/${supplier}`;

  if (drawer === undefined) return href;
  if (typeof drawer === "string") return `${href}?${drawer}=1`;

  return `${href}?${new URLSearchParams(drawer)}`;
}

export function supplierStatementHref(supplier: string, params?: URLSearchParams): string {
  return withParams(`${SUPPLIERS_HREF}/${supplier}/statement`, params);
}

export function usersHref(params: ListPageParams = {}): string {
  return listPageHref(USERS_HREF, params);
}

export const ROLES_HREF = `${USERS_HREF}/roles`;

export function rolesHref(
  drawer?: { create: true } | { edit: string } | { remove: string },
): string {
  if (drawer === undefined) return ROLES_HREF;
  if ("create" in drawer) return `${ROLES_HREF}?new=1`;
  if ("edit" in drawer) return `${ROLES_HREF}?${new URLSearchParams({ edit: drawer.edit })}`;

  return `${ROLES_HREF}?${new URLSearchParams({ delete: drawer.remove })}`;
}

export function settingsProjectHref(project: string): string {
  return `${SETTINGS_PROJECTS_HREF}/${project}`;
}

export function deleteProjectHref(project: string): string {
  return `${settingsProjectHref(project)}?delete=1`;
}

export function editProjectHref(project: string): string {
  return `${settingsProjectHref(project)}/edit`;
}

export function newGrinderHref(project: string): string {
  return `${settingsProjectHref(project)}/machines/new`;
}

export function grinderHref(project: string, grinder: string): string {
  return `${settingsProjectHref(project)}/machines/${grinder}`;
}

export function shipmentHref(shipment: string, from?: "history"): string {
  const href = `${SHIPMENTS_HREF}/${shipment}`;

  return from === undefined ? href : `${href}?${new URLSearchParams({ from })}`;
}

function withParams(href: string, params: URLSearchParams | undefined): string {
  const query = params?.toString() ?? "";

  return query === "" ? href : `${href}?${query}`;
}

export const AUDIT_LOG_HREF = "/audit-log";

export function auditLogHref(list?: URLSearchParams): string {
  return withParams(AUDIT_LOG_HREF, list);
}

export const ACCOUNTING_HREF = "/accounting";

export function accountingHref(params?: URLSearchParams): string {
  return withParams(ACCOUNTING_HREF, params);
}

export function accountingProjectHref(project: string, params?: URLSearchParams): string {
  return withParams(`${ACCOUNTING_HREF}/projects/${project}`, params);
}

export function accountingCategoryStatementHref(project: string, params: URLSearchParams): string {
  return withParams(`${ACCOUNTING_HREF}/projects/${project}/category-statement`, params);
}

export const CASH_HREF = "/cash";

export function cashProjectHref(project: string, params?: URLSearchParams): string {
  return withParams(`${CASH_HREF}/projects/${project}`, params);
}

export const PARK_CASH_HREF = "/park-cash";

/** One project's park statement. */
export function parkStatementHref(project: string, params?: URLSearchParams): string {
  return withParams(`${PARK_CASH_HREF}/projects/${project}`, params);
}

export const VEHICLES_HREF = "/vehicles";

export const NEW_VEHICLE_HREF = `${VEHICLES_HREF}?add=1`;

export function vehicleHref(vehicle: string, params?: URLSearchParams): string {
  return withParams(`${VEHICLES_HREF}/${vehicle}`, params);
}

export const MINES_HREF = "/mines";

export const NEW_MINE_HREF = `${MINES_HREF}?add=1`;

export function mineHref(mine: string, params?: URLSearchParams): string {
  return withParams(`${MINES_HREF}/${mine}`, params);
}

export const REFINING_BOX_HREF = "/refining-box";

export function refiningBoxProjectHref(project: string, params?: URLSearchParams): string {
  return withParams(`${REFINING_BOX_HREF}/projects/${project}`, params);
}

export const DAILY_CASH_HREF = "/daily-cash";

export function dailyCashProjectHref(project: string, params?: URLSearchParams): string {
  return withParams(`${DAILY_CASH_HREF}/projects/${project}`, params);
}

export function shipmentsProjectHref(project: string, list?: URLSearchParams): string {
  return withParams(`${SHIPMENTS_HREF}/projects/${project}`, list);
}

export function startGrindingHref(
  project: string,
  shipmentNumber: string,
  list?: URLSearchParams,
): string {
  const params = new URLSearchParams(list);
  params.set("grind", shipmentNumber);

  return shipmentsProjectHref(project, params);
}

export function shipmentsHistoryHref(project: string, list?: URLSearchParams): string {
  return withParams(`${SHIPMENTS_HREF}/projects/${project}/history`, list);
}

export function millingProjectHref(project: string, list?: URLSearchParams): string {
  return withParams(`${MILLING_HREF}/projects/${project}`, list);
}

export function millingMachineHref(
  project: string,
  machine: number,
  list?: URLSearchParams,
): string {
  return withParams(`${MILLING_HREF}/projects/${project}/machines/${machine}`, list);
}

export function editMillingOperationHref(project: string, machine: number): string {
  return `${millingMachineHref(project, machine)}?edit=1`;
}

type NewMillingOperationRequest = {
  shipmentNumber?: string;
  machine?: number;
  list?: URLSearchParams;
};

export function newMillingOperationHref(
  project: string,
  request: NewMillingOperationRequest = {},
): string {
  const query = new URLSearchParams(request.list);
  query.set("operation", "new");

  if (request.shipmentNumber !== undefined) query.set("shipment", request.shipmentNumber);
  if (request.machine !== undefined) query.set("machine", String(request.machine));

  return `${millingProjectHref(project)}?${query.toString()}`;
}

export function refiningProjectHref(project: string, list?: URLSearchParams): string {
  return withParams(`${REFINING_HREF}/projects/${project}`, list);
}

function refiningDrawerHref(
  project: string,
  drawer: "grinding" | "edit",
  id: string,
  list?: URLSearchParams,
): string {
  const params = new URLSearchParams(list);
  params.set(drawer, id);

  return refiningProjectHref(project, params);
}

export function startRefiningHref(
  project: string,
  grindingOperation: string,
  list?: URLSearchParams,
): string {
  return refiningDrawerHref(project, "grinding", grindingOperation, list);
}

export function editRefiningHref(
  project: string,
  refining: string,
  list?: URLSearchParams,
): string {
  return refiningDrawerHref(project, "edit", refining, list);
}

export function inventoryProjectHref(project: string, newResource = false): string {
  const base = `${INVENTORY_HREF}/projects/${project}`;

  return newResource ? `${base}?new=resource` : base;
}

export const resourceActions = ["increase", "decrease", "delete"] as const;

export type ResourceAction = (typeof resourceActions)[number];

export function resourceHref(
  resource: string,
  { page = 1, action, pay }: { page?: number; action?: ResourceAction; pay?: string } = {},
): string {
  const query = new URLSearchParams();

  if (page > 1) query.set("page", String(page));
  if (action !== undefined) query.set("action", action);
  if (pay !== undefined) query.set("pay", pay);

  const queryString = query.toString();
  const base = `${INVENTORY_HREF}/resources/${resource}`;

  return queryString === "" ? base : `${base}?${queryString}`;
}

export function settlementsProjectHref(
  project: string,
  params: Pick<ListPageParams, "query" | "page"> = {},
): string {
  return listPageHref(`${SETTLEMENTS_HREF}/projects/${project}`, params);
}

export function settlementHref(settlement: string, drawer?: "edit" | "delete"): string {
  const href = `${SETTLEMENTS_HREF}/${settlement}`;

  return drawer === undefined ? href : `${href}?${drawer}=1`;
}

export function newSettlementHref(
  choice: { customer?: string; project?: string; partial?: boolean } = {},
): string {
  const search = new URLSearchParams();

  if (choice.customer !== undefined) search.set("customer", choice.customer);
  if (choice.project !== undefined) search.set("project", choice.project);
  if (choice.partial === true) search.set("kind", "partial");

  const queryString = search.toString();

  return queryString === "" ? `${SETTLEMENTS_HREF}/new` : `${SETTLEMENTS_HREF}/new?${queryString}`;
}

export const EMPLOYEES_HREF = "/employees";

export function employeesProjectHref(
  project: string,
  drawer?: { create: true } | { edit: string } | { remove: string },
): string {
  const href = `${EMPLOYEES_HREF}/projects/${project}`;

  if (drawer === undefined) return href;
  if ("create" in drawer) return `${href}?new=1`;
  if ("edit" in drawer) return `${href}?${new URLSearchParams({ edit: drawer.edit })}`;

  return `${href}?${new URLSearchParams({ delete: drawer.remove })}`;
}

const employeeRecordParams = {
  editWithdrawal: "withdrawal",
  deleteWithdrawal: "deleteWithdrawal",
  editAbsence: "absence",
  deleteAbsence: "deleteAbsence",
  editDebt: "debt",
  deleteDebt: "deleteDebt",
  editPayment: "payment",
  deletePayment: "deletePayment",
} as const;

type EmployeeRecordAction = keyof typeof employeeRecordParams;

const employeeRecordActions = Object.keys(employeeRecordParams).filter(
  (key): key is EmployeeRecordAction => key in employeeRecordParams,
);

export type EmployeeDrawer =
  | "edit"
  | "delete"
  | "withdraw"
  | "raise"
  | "addAbsence"
  | "suspend"
  | "resume"
  | "addDebt"
  | "addPayment"
  | Partial<Record<EmployeeRecordAction, string>>;

export function employeeHref(employee: string, drawer?: EmployeeDrawer): string {
  const href = `${EMPLOYEES_HREF}/${employee}`;

  if (drawer === undefined) return href;
  if (typeof drawer === "string") return `${href}?${drawer}=1`;

  const params = employeeRecordActions.flatMap((action) => {
    const id = drawer[action];

    return id === undefined ? [] : [[employeeRecordParams[action], id]];
  });

  return `${href}?${new URLSearchParams(params)}`;
}
