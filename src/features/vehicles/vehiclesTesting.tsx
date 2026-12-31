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
import { VehicleScreen, vehicleLoader } from "./VehicleScreen";
import { VehiclesScreen, vehiclesLoader } from "./VehiclesScreen";

export const API = `${window.location.origin}/api/v1`;
export const server = setupServer();
export const text = messages.vehicles;
export const common = messages.common;

const allRights: Access = { ...noAccess, superuser: true };

export const viewOnly: Access = {
  ...noAccess,
  rights: rightsFromApi([{ module: "vehicles", can_view: true }]),
};

const stamps = { created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-01T08:00:00Z" };

const page = (results: readonly object[]) => HttpResponse.json({ count: results.length, results });

export const apiVehicle: ApiSchema<"Vehicle"> = {
  id: 7,
  name: "Toyota Hilux",
  plate_number: "1234 AB 00",
  vehicle_type: "hilux",
  vehicle_type_display: "Hilux",
  opening_balance: "10000.00",
  total_income: "20000.00",
  total_expense: "12000.00",
  balance: "18000.00",
  ...stamps,
};

export const apiStatement: ApiSchema<"VehicleStatement"> = {
  vehicle: 7,
  name: "Toyota Hilux",
  plate_number: "1234 AB 00",
  opening_balance: "10000.00",
  total_income: "20000.00",
  total_expense: "12000.00",
  closing_balance: "18000.00",
  transactions: [
    {
      id: 20,
      transaction_date: "2026-12-05T08:00:00Z",
      transaction_type: "income",
      category: 3,
      category_name: "Location",
      description: "",
      shipment_payment: null,
      shipment: null,
      amount: "20000.00",
      balance: "30000.00",
    },
    {
      id: 21,
      transaction_date: "2026-12-10T09:00:00Z",
      transaction_type: "expense",
      category: 4,
      category_name: "Carburant",
      description: "Plein",
      shipment_payment: null,
      shipment: null,
      amount: "12000.00",
      balance: "18000.00",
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

export function serveVehicles(sent: Sent[]) {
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
      http.get(`${API}/vehicles/`, () => page([apiVehicle])),
      http.get(`${API}/vehicles/7/`, () => HttpResponse.json(apiVehicle)),
      http.get(`${API}/vehicles/9/`, () => new HttpResponse(null, { status: 404 })),
      http.get(`${API}/projects/9/`, () => HttpResponse.json({ id: 9, name: "Zouérat 9" })),
      http.get(`${API}/vehicle-transactions/`, () => page([])),
      http.get(`${API}/vehicles/7/statement/`, record(200, apiStatement)),
      http.get(`${API}/vehicle-categories/`, () =>
        page([category(3, "Location", "income"), category(4, "Carburant", "expense")]),
      ),
      http.post(`${API}/vehicles/`, record(201, { ...apiVehicle, id: 8 })),
      http.patch(`${API}/vehicles/7/`, record(200, apiVehicle)),
      http.delete(`${API}/vehicles/7/`, record(204, null)),
      http.post(`${API}/vehicle-categories/`, record(201, category(5, "Pneus", "expense"))),
      http.post(`${API}/vehicle-transactions/`, record(201, {})),
      http.patch(`${API}/vehicle-transactions/21/`, record(200, {})),
      http.delete(`${API}/vehicle-transactions/21/`, record(204, null)),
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
          { path: "vehicles", loader: vehiclesLoader, element: <VehiclesScreen /> },
          { path: "vehicles/:vehicle", loader: vehicleLoader, element: <VehicleScreen /> },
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
