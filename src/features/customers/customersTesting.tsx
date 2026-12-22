import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { noAccess } from "@/lib/access";
import type { Access } from "@/lib/access";
import type { ApiSchema } from "@/lib/api/client";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { CustomersProjectScreen, customersProjectLoader } from "./CustomersProjectScreen";
import { CustomersScreen, customersLoader } from "./CustomersScreen";

const API = `${window.location.origin}/api/v1`;
export const CUSTOMERS_URL = `${API}/customers/`;
export const PROJECTS_URL = `${API}/projects/`;
export const server = setupServer();

const allRights: Access = { ...noAccess, superuser: true };

const stamps = { created_at: "2026-09-01T08:00:00Z", updated_at: "2026-09-01T08:00:00Z" };

export const apiProjects = [
  { id: 3, name: "Zouérat 1", status: "active", capital: "0.00", ...stamps },
  { id: 5, name: "Sfariyat 1", status: "active", capital: "0.00", ...stamps },
];

export const apiCustomers = [
  { id: 1, full_name: "Ahmed", phone: "+222 22 41 18 30", debt_remaining: "40000.00" },
  { id: 2, full_name: "Fatima", phone: "+222 36 52 07 14", debt_remaining: "0.00" },
].map((customer) => ({
  ...customer,
  project: 3,
  project_name: "Zouérat 1",
  is_active: true,
  ...stamps,
}));

export const apiCustomer = {
  id: 7,
  project: 3,
  project_name: "Zouérat 1",
  full_name: "Ahmed",
  phone: "+22222411830",
  is_active: true,
  ...stamps,
};

export const apiStatement: ApiSchema<"CustomerStatement"> = {
  customer: 7,
  name: "Ahmed",
  phone: "+22222411830",
  project: 3,
  project_name: "Zouérat 1",
  opening_balance: "5000.00",
  total_debts: "30000.00",
  total_paid: "10000.00",
  closing_balance: "25000.00",
  balance_status: "owed",
  transactions: [
    {
      type: "debt",
      id: 4,
      date: "2026-10-02T09:00:00Z",
      amount: "30000.00",
      description: "Carburant",
      created_by_name: "Aicha",
      recorded_at: "2026-10-02T09:00:00Z",
      balance: "35000.00",
    },
    {
      type: "payment",
      id: 9,
      date: "2026-10-05T09:00:00Z",
      amount: "10000.00",
      description: "",
      created_by_name: null,
      recorded_at: "2026-10-05T09:00:00Z",
      balance: "25000.00",
    },
  ],
  settlements: [
    {
      id: 12,
      number: "STL-00012",
      kind: "final",
      date: "2026-10-06T10:00:00Z",
      project: 3,
      project_name: "Zouérat 1",
      shipment_number: "SHP-00052",
      transport: "4000.00",
      unloading: "500.00",
      grinding: "2000.00",
      refining: "1500.00",
      debts: "0.00",
      total_due: "8000.00",
      total_cost: "4500.00",
      return_amount: "4000.00",
      loss: "500.00",
      profit: null,
    },
  ],
  settlements_total: {
    transport: "4000.00",
    unloading: "500.00",
    grinding: "2000.00",
    refining: "1500.00",
    debts: "0.00",
    total_due: "8000.00",
    total_cost: "4500.00",
    return_amount: "4000.00",
    loss: "500.00",
    profit: "0.00",
  },
};

export function serveCustomers() {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  beforeEach(() => {
    server.use(
      http.get(PROJECTS_URL, () =>
        HttpResponse.json({ count: apiProjects.length, results: apiProjects }),
      ),
    );
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

export function answerList(count: number, results: readonly object[], seen: URL[] = []) {
  server.use(
    http.get(CUSTOMERS_URL, ({ request }) => {
      seen.push(new URL(request.url));
      return HttpResponse.json({ count, results });
    }),
  );

  return seen;
}

export function openAt(path: string, access: Access = allRights) {
  const router = createMemoryRouter(
    [
      {
        path: "/:locale",
        children: [
          { path: "customers", loader: customersLoader, element: <CustomersScreen /> },
          {
            path: "customers/projects/:project",
            loader: customersProjectLoader,
            element: <CustomersProjectScreen />,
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
