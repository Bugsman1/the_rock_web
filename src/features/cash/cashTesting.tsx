import { render, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import type { ApiSchema } from "@/lib/api/client";
import type { Access } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { CashProjectScreen, cashProjectLoader } from "./CashProjectScreen";
import { CashScreen, cashLoader } from "./CashScreen";

export const API = `${window.location.origin}/api/v1`;
export const server = setupServer();
export const text = messages.cash;
export const common = messages.common;

const allRights: Access = { ...noAccess, superuser: true };

export const viewOnly: Access = {
  ...noAccess,
  rights: rightsFromApi([{ module: "cash", can_view: true }]),
};

const stamps = { created_at: "2026-11-10T08:00:00Z", updated_at: "2026-11-10T08:00:00Z" };

export const page = (results: readonly object[], count = results.length) =>
  HttpResponse.json({ count, results });

export const apiTransaction: ApiSchema<"CashTransaction"> = {
  id: 9,
  project: 3,
  project_name: "Zouérat 1",
  transaction_type: "expense",
  transaction_type_display: "Dépense",
  category: "fuel",
  category_id: null,
  category_display: "Carburant",
  amount: "15000.00",
  transaction_date: "2026-11-12T09:30:00Z",
  description: "Gasoil groupe",
  customer: null,
  customer_name: "",
  supplier: 5,
  supplier_name: "Sidi Fournitures",
  employee: null,
  employee_name: "",
  grinder: null,
  grinder_code: "",
  source: "manual",
  cash_box: "project",
  cash_box_display: "Caisse du projet",
  employee_withdrawal: null,
  refining_operation: null,
  supplier_payment: null,
  debt_payment: null,
  shipment_payment: null,
  settlement_return: null,
  mine_transaction: null,
  vehicle_transaction: null,
  unloaded_shipment: null,
  unloaded_arrival: null,
  park_transfer: null,
  settlement_debt: null,
  status: "pending",
  status_display: "En attente",
  is_approved: false,
  approved_at: null,
  approved_by_name: null,
  rejected_at: null,
  rejected_by_name: null,
  custom_category: null,
  cancelled_at: null,
  cancelled_by_name: null,
  cancel_reason: "",
  cancelled_shipment: null,
  shipment_debt: null,
  daily_funding: null,
  taxed_shipment: null,
  taken_back_shipment: null,
  created_by_name: "Aicha",
  ...stamps,
};

export const automaticTransaction: ApiSchema<"CashTransaction"> = {
  ...apiTransaction,
  id: 10,
  transaction_type: "income",
  category: "customer_debt_payment",
  category_display: "Dette client",
  amount: "40000.00",
  description: "Remboursement",
  customer: 7,
  customer_name: "Ahmed",
  supplier: null,
  supplier_name: "",
  source: "debt_payment",
  debt_payment: 4,
};

const category = (value: string, label: string, type: string, automatic = false) => ({
  id: null,
  value,
  label,
  transaction_type: type,
  is_automatic: automatic,
  is_custom: false,
});

export const apiCustomCategory = {
  id: 4,
  name: "Pneus",
  transaction_type: "expense",
  transaction_type_display: "Dépense",
  is_active: true,
  ...stamps,
};

export const apiCategories = [
  category("grinding_income", "Broyage", "income"),
  category("customer_debt_payment", "Paiement de dette client", "income", true),
  category("wages", "Salaires de production", "expense"),
  category("fuel", "Carburant", "expense"),
  category("supplier_payment", "Paiement fournisseur", "expense", true),
  category("trucks", "Camions", "expense"),
  category("daily_expenses", "Dépenses quotidiennes", "expense"),
  category("other_expense", "Autres dépenses", "expense"),
  { ...category("4", "Pneus", "expense"), id: 4, is_custom: true },
];

export const project = (id: number, name: string, site: string) => ({
  id,
  name,
  site,
  status: "active",
  capital: "0.00",
  is_active: true,
  ...stamps,
});

export const apiBalance = {
  project: 3,
  project_name: "Zouérat 1",
  capital: "1000000.00",
  income: "40000.00",
  expense: "15000.00",
  net: "25000.00",
  owner_balance: "1025000.00",
  refiners_income: "3000.00",
  refiners_expense: "1000.00",
  refiners_balance: "2000.00",
  east_park_balance: "0.00",
  west_park_balance: "0.00",
  balance: "1027000.00",
};

export type Sent = { method: string; path: string; body: unknown; key: string | null };

export function serveCash(sent: Sent[]) {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  beforeEach(() => {
    sent.length = 0;
    sessionStorage.clear();
    const record =
      (status: number, reply: object | null) =>
      async ({ request }: { request: Request }) => {
        sent.push({
          method: request.method,
          path: new URL(request.url).pathname.replace("/api/v1", ""),
          body: request.method === "DELETE" ? undefined : await request.json(),
          key: request.headers.get("Idempotency-Key"),
        });
        return reply === null
          ? new HttpResponse(null, { status })
          : HttpResponse.json(reply, { status });
      };

    server.use(
      http.get(`${API}/cash-transactions/balance/`, () =>
        HttpResponse.json([
          apiBalance,
          {
            project: 4,
            project_name: "Sfariyat 1",
            capital: "0.00",
            income: "0.00",
            expense: "2000.00",
            net: "-2000.00",
            owner_balance: "-2000.00",
            refiners_income: "0.00",
            refiners_expense: "0.00",
            refiners_balance: "0.00",
            east_park_balance: "0.00",
            west_park_balance: "0.00",
            balance: "-2000.00",
          },
        ]),
      ),
      http.get(`${API}/cash-transactions/categories/`, () => HttpResponse.json(apiCategories)),
      http.get(`${API}/cash-transactions/`, () => page([apiTransaction, automaticTransaction])),
      http.get(`${API}/cash-transactions/9/`, () => HttpResponse.json(apiTransaction)),
      http.get(`${API}/cash-transactions/10/`, () => HttpResponse.json(automaticTransaction)),
      http.get(`${API}/shipments/`, () => page([])),
      http.get(`${API}/projects/`, () =>
        page([project(3, "Zouérat 1", "zouerat"), project(4, "Sfariyat 1", "sfariyat")]),
      ),
      http.get(`${API}/suppliers/`, () =>
        page([
          {
            id: 5,
            name: "Sidi Fournitures",
            paid_amount: "0.00",
            delivered_amount: "0.00",
            balance: "0.00",
            resources: [],
            ...stamps,
          },
        ]),
      ),
      http.get(`${API}/customers/`, () =>
        page([{ id: 7, full_name: "Ahmed", phone: "+22222411830", ...stamps }]),
      ),
      http.get(`${API}/customers/7/`, () =>
        HttpResponse.json({ id: 7, full_name: "Ahmed", phone: "+22222411830", ...stamps }),
      ),
      http.post(`${API}/cash-transactions/`, record(201, apiTransaction)),
      http.patch(`${API}/cash-transactions/9/`, record(200, apiTransaction)),
      http.delete(`${API}/cash-transactions/9/`, record(204, null)),
      http.post(`${API}/daily-cash-fundings/`, record(201, {})),
      http.post(
        `${API}/cash-transactions/9/cancel/`,
        record(200, { ...apiTransaction, status: "cancelled" }),
      ),
      http.post(
        `${API}/cash-categories/`,
        record(201, { ...apiCustomCategory, id: 6, name: "Loyer" }),
      ),
    );
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

export function openAt(path: string, access: Access = allRights) {
  const router = createMemoryRouter(
    [
      {
        path: "/:locale",
        children: [
          { path: "cash", loader: cashLoader, element: <CashScreen /> },
          {
            path: "cash/projects/:project",
            loader: cashProjectLoader,
            element: <CashProjectScreen />,
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <AccessContext value={access}>
        <RouterProvider router={router} />
      </AccessContext>
    </IntlProvider>,
  );

  return router;
}

export function cellsOf(row: HTMLElement | undefined) {
  if (row === undefined) {
    throw new Error("row missing");
  }

  return within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
}
