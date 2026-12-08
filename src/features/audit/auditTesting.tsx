import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import messages from "@/messages/fr.json";
import { AuditLogScreen, auditLogLoader } from "./AuditLogScreen";

export const API = `${window.location.origin}/api/v1`;
export const server = setupServer();
export const text = messages.auditLog;
export const common = messages.common;
export const filters = messages.filters;

export const page = (results: readonly object[]) =>
  HttpResponse.json({ count: results.length, results });

export const apiUpdate: ApiSchema<"AuditLog"> = {
  id: 12,
  timestamp: "2026-11-13T09:30:00Z",
  when: "13 novembre 2026 à 09:30",
  action: "update",
  action_display: "Modification",
  item_type: "Ressource",
  item_name: "Mercure",
  project_name: "Zouérat 1",
  user_name: "Aicha",
  description:
    "Aicha a modifié la quantité actuelle de la ressource « Mercure » de « 8,5 » à « 7 » le 13 novembre 2026 à 09:30.",
  changes: [
    { label: "Quantité actuelle", before: "8,5", after: "7" },
    { label: "Notes", before: null, after: "Vérifié" },
  ],
};

export const apiCreate: ApiSchema<"AuditLog"> = {
  ...apiUpdate,
  id: 13,
  action: "create",
  item_type: "Fournisseur",
  item_name: "Sidi Fournitures",
  description: "Aicha a ajouté le fournisseur « Sidi Fournitures » le 13 novembre 2026 à 09:30.",
  changes: [
    { label: "Nom", before: null, after: "Sidi Fournitures" },
    { label: "Téléphone", before: null, after: null },
  ],
};

export const apiDelete: ApiSchema<"AuditLog"> = {
  ...apiUpdate,
  id: 14,
  action: "delete",
  item_type: "Paiement fournisseur",
  item_name: "1 000",
  description: "Aicha a supprimé le paiement fournisseur « 1 000 » le 13 novembre 2026 à 09:30.",
  changes: [{ label: "Montant", before: "1 000", after: null }],
};

export const apiModels = [
  { model: "Supplier", model_name: "Fournisseur" },
  { model: "Resource", model_name: "Ressource" },
];

export const apiUsers = [
  { id: 4, full_name: "Aicha", phone: "+22222411830", must_change_password: false },
];

export const apiProjects = [{ id: 3, name: "Zouérat 1", site: "zouerat", is_active: true }];

export function serveAudit() {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  beforeEach(() => {
    server.use(
      http.get(`${API}/audit-logs/`, () => page([apiUpdate, apiCreate])),
      http.get(`${API}/audit-logs/models/`, () => HttpResponse.json(apiModels)),
      http.get(`${API}/audit-logs/:id/`, ({ params }) => {
        const entry = [apiUpdate, apiCreate, apiDelete].find(
          (candidate) => String(candidate.id) === params.id,
        );
        return entry === undefined
          ? new HttpResponse(null, { status: 404 })
          : HttpResponse.json(entry);
      }),
      http.get(`${API}/users/`, () => page(apiUsers)),
      http.get(`${API}/projects/`, () => page(apiProjects)),
    );
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

export function openAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/fr",
        children: [{ path: "audit-log", loader: auditLogLoader, element: <AuditLogScreen /> }],
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <RouterProvider router={router} />
    </IntlProvider>,
  );

  return router;
}
