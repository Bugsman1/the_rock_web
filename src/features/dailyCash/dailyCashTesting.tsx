import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import type { Access } from "@/lib/access";
import type { ApiSchema } from "@/lib/api/client";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { DailyCashProjectScreen, dailyCashProjectLoader } from "./DailyCashProjectScreen";
import { DailyCashScreen, dailyCashLoader } from "./DailyCashScreen";

export const API = `${window.location.origin}/api/v1`;
export const server = setupServer();
export const text = messages.dailyCash;
export const common = messages.common;

const allRights: Access = { ...noAccess, superuser: true };

export const receptionist: Access = {
  ...noAccess,
  rights: rightsFromApi([{ module: "daily_cash", can_view: true, can_add: true }]),
};

const stamps = { created_at: "2026-12-05T08:00:00Z", updated_at: "2026-12-05T08:00:00Z" };

const page = (results: readonly object[]) => HttpResponse.json({ count: results.length, results });

const project = (id: number, name: string) => ({
  id,
  name,
  site: "zouerat",
  status: "active",
  capital: "0.00",
  is_active: true,
  ...stamps,
});

export const apiDailyBalance: ApiSchema<"DailyCashBalance"> = {
  project: 3,
  project_name: "Zouérat 1",
  project_site: "zouerat",
  income: "20000.00",
  expense: "4500.00",
  balance: "15500.00",
  pending_expense: "1500.00",
  available: "14000.00",
};

const movement = {
  project: 3,
  project_name: "Zouérat 1",
  category: "daily_expenses",
  category_display: "Dépenses quotidiennes",
  approved_at: null,
  rejected_at: null,
  cancelled_at: null,
  cancel_reason: "",
  created_by_name: "Mariem",
  ...stamps,
} as const;

export const apiSpend: ApiSchema<"DailyExpense"> = {
  ...movement,
  id: 21,
  transaction_type: "expense",
  transaction_type_display: "Dépense",
  amount: "1500.00",
  transaction_date: "2026-12-05T09:30:00Z",
  description: "Thé et sucre",
  daily_funding: null,
  status: "pending",
  status_display: "En attente",
};

export const apiFunding: ApiSchema<"DailyExpense"> = {
  ...movement,
  id: 20,
  transaction_type: "income",
  transaction_type_display: "Entrée",
  category: "project_funding",
  category_display: "Alimentation",
  amount: "20000.00",
  transaction_date: "2026-12-05T08:00:00Z",
  description: "",
  daily_funding: 4,
  status: "approved",
  status_display: "Approuvé",
};

export type Sent = { method: string; path: string; body: unknown; key: string | null };

export function serveDailyCash(sent: Sent[]) {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  beforeEach(() => {
    sent.length = 0;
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
      http.get(`${API}/projects/`, () => page([project(3, "Zouérat 1"), project(4, "Sfariyat 1")])),
      http.get(`${API}/daily-cash/balance/`, () =>
        HttpResponse.json([
          apiDailyBalance,
          { ...apiDailyBalance, project: 4, project_name: "Sfariyat 1" },
        ]),
      ),
      http.get(`${API}/daily-cash/`, () => page([apiSpend, apiFunding])),
      http.get(`${API}/daily-cash/21/`, () => HttpResponse.json(apiSpend)),
      http.get(`${API}/daily-cash/20/`, () => HttpResponse.json(apiFunding)),
      http.post(`${API}/daily-cash/`, record(201, apiSpend)),
      http.patch(`${API}/daily-cash/21/`, record(200, apiSpend)),
      http.delete(`${API}/daily-cash/21/`, record(204, null)),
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
          { path: "daily-cash", loader: dailyCashLoader, element: <DailyCashScreen /> },
          {
            path: "daily-cash/projects/:project",
            loader: dailyCashProjectLoader,
            element: <DailyCashProjectScreen />,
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
