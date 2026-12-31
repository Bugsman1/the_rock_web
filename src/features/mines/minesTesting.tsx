import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import { noAccess, rightsFromApi } from "@/lib/access";
import type { Access } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { MineScreen, mineLoader } from "./MineScreen";
import { MinesScreen, minesLoader } from "./MinesScreen";

export const API = `${window.location.origin}/api/v1`;
export const server = setupServer();
export const text = messages.mines;
export const account = messages.account;
export const common = messages.common;

const allRights: Access = { ...noAccess, superuser: true };

export const viewOnly: Access = {
  ...noAccess,
  rights: rightsFromApi([{ module: "mines", can_view: true }]),
};

const stamps = { created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-01T08:00:00Z" };

const page = (results: readonly object[]) => HttpResponse.json({ count: results.length, results });

export const apiMine: ApiSchema<"Mine"> = {
  id: 3,
  name: "Mine de Tasiast",
  latitude: "20.567500",
  longitude: "-15.540000",
  opening_balance: "0.00",
  total_income: "20000.00",
  total_expense: "12000.00",
  balance: "8000.00",
  ...stamps,
};

export const apiStatement: ApiSchema<"MineStatement"> = {
  mine: 3,
  name: "Mine de Tasiast",
  latitude: "20.567500",
  longitude: "-15.540000",
  opening_balance: "0.00",
  total_income: "20000.00",
  total_expense: "12000.00",
  closing_balance: "8000.00",
  transactions: [
    {
      id: 20,
      transaction_date: "2026-12-05T08:00:00Z",
      transaction_type: "income",
      category: 3,
      category_name: "Vente de minerai",
      description: "",
      amount: "20000.00",
      balance: "20000.00",
    },
    {
      id: 21,
      transaction_date: "2026-12-10T09:00:00Z",
      transaction_type: "expense",
      category: 4,
      category_name: "Gardiennage",
      description: "Décembre",
      amount: "12000.00",
      balance: "8000.00",
    },
  ],
};

const category = (id: number, name: string, type: "income" | "expense") => ({
  id,
  name,
  transaction_type: type,
  transaction_type_display: type,
  ...stamps,
});

export type Sent = {
  method: string;
  path: string;
  query: string;
  body: unknown;
  key: string | null;
};

export function serveMines(sent: Sent[]) {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  beforeEach(() => {
    sent.length = 0;
    const record =
      (status: number, reply: object | null) =>
      async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        sent.push({
          method: request.method,
          path: url.pathname.replace("/api/v1", ""),
          query: url.search,
          body:
            request.method === "GET" || request.method === "DELETE"
              ? undefined
              : await request.json(),
          key: request.headers.get("Idempotency-Key"),
        });
        return reply === null
          ? new HttpResponse(null, { status })
          : HttpResponse.json(reply, { status });
      };

    server.use(
      http.get(`${API}/mines/`, () => page([apiMine])),
      http.get(`${API}/mines/3/`, () => HttpResponse.json(apiMine)),
      http.get(`${API}/mines/3/statement/`, record(200, apiStatement)),
      http.get(`${API}/projects/9/`, () => HttpResponse.json({ id: 9, name: "Zouérat 9" })),
      http.get(`${API}/mine-transactions/`, () =>
        page([{ id: 21, project: 1, project_name: "Zouérat" }]),
      ),
      http.get(`${API}/mine-categories/`, () =>
        page([category(3, "Vente de minerai", "income"), category(4, "Gardiennage", "expense")]),
      ),
      http.post(`${API}/mines/`, record(201, { ...apiMine, id: 8 })),
      http.patch(`${API}/mines/3/`, record(200, apiMine)),
      http.delete(`${API}/mines/3/`, record(204, null)),
      http.post(`${API}/mine-categories/`, record(201, category(5, "Carburant", "expense"))),
      http.post(`${API}/mine-transactions/`, record(201, {})),
      http.patch(`${API}/mine-transactions/21/`, record(200, {})),
      http.delete(`${API}/mine-transactions/21/`, record(204, null)),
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
          { path: "mines", loader: minesLoader, element: <MinesScreen /> },
          { path: "mines/:mine", loader: mineLoader, element: <MineScreen /> },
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
