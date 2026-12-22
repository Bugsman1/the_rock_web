import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import type { Access } from "@/lib/access";
import type { ApiSchema } from "@/lib/api/client";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { RefiningBoxProjectScreen, refiningBoxProjectLoader } from "./RefiningBoxProjectScreen";
import { RefiningBoxScreen, refiningBoxLoader } from "./RefiningBoxScreen";

const API = `${window.location.origin}/api/v1`;
const server = setupServer();
const text = messages.refiningBox;
const projectTitle = (name: string) => messages.common.projectTitle.replace("{name}", name);
const grams = (value: string) => text.grams.replace("{grams}", value);
const stamps = { created_at: "2026-12-22T08:00:00Z", updated_at: "2026-12-22T08:00:00Z" };
const page = (results: readonly object[]) => HttpResponse.json({ count: results.length, results });
const project = (id: number, name: string) => ({
  id,
  name,
  status: "active",
  capital: "0.00",
  is_active: true,
  ...stamps,
});

const apiBox: ApiSchema<"RefiningBox"> = {
  id: 9,
  project: 3,
  project_name: "Zouérat 1",
  resource: 2,
  resource_name: "Mercure",
  quantity: "450.500",
  updated_at: "2026-12-22T08:00:00Z",
};

const apiMovement: ApiSchema<"RefiningBoxHistory"> = {
  id: 1,
  box: 9,
  project_name: "Zouérat 1",
  change_type: "taken",
  quantity: "50.000",
  quantity_before: "500.500",
  quantity_after: "450.500",
  shipment_number: "SHP-00052",
  grinding_operation: 5,
  grinding_sequence: 2,
  grinder_code: "P3-1",
  refining_operation: null,
  stock_history: null,
  note: "",
  created_by_name: "Aicha",
  created_at: "2026-12-22T09:00:00Z",
};

const grinder: Access = {
  ...noAccess,
  rights: rightsFromApi([{ module: "grinding", can_view: true, can_add: true }]),
};

type Sent = { body: unknown; key: string | null };
const sent: Sent[] = [];

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  sent.length = 0;
  server.use(
    http.get(`${API}/projects/`, () => page([project(3, "Zouérat 1"), project(4, "Sfariyat 1")])),
    http.get(`${API}/refining-boxes/`, ({ request }) =>
      page(new URL(request.url).searchParams.get("project") === "4" ? [] : [apiBox]),
    ),
    http.get(`${API}/refining-box-history/`, () => page([apiMovement])),
    http.post(`${API}/refining-boxes/fund/`, async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get("Idempotency-Key") });
      return HttpResponse.json(apiMovement, { status: 201 });
    }),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function openAt(path: string, access: Access = { ...noAccess, superuser: true }) {
  const router = createMemoryRouter(
    [
      {
        path: "/:locale",
        children: [
          { path: "refining-box", loader: refiningBoxLoader, element: <RefiningBoxScreen /> },
          {
            path: "refining-box/projects/:project",
            loader: refiningBoxProjectLoader,
            element: <RefiningBoxProjectScreen />,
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

describe("RefiningBoxScreen", () => {
  it("shows the mercury in each project's box, 0 for a project never funded", async () => {
    openAt("/fr/refining-box");

    const zouerat = await screen.findByRole("heading", { name: projectTitle("Zouérat 1") });
    const sfariyat = screen.getByRole("heading", { name: projectTitle("Sfariyat 1") });

    expect(zouerat.closest("section")).toHaveTextContent(grams("450,5"));
    expect(sfariyat.closest("section")).toHaveTextContent(grams("0"));
  });

  it("goes straight to the only project's box", async () => {
    server.use(http.get(`${API}/projects/`, () => page([project(3, "Zouérat 1")])));
    const router = openAt("/fr/refining-box");

    expect(await screen.findByRole("heading", { name: projectTitle("Zouérat 1") })).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/refining-box/projects/3");
  });
});

describe("RefiningBoxProjectScreen", () => {
  it("lists the box's movements with their shipment and grinding", async () => {
    openAt("/fr/refining-box/projects/3");

    expect(await screen.findByText(text.types.taken)).toBeVisible();
    expect(screen.getByText("SHP-00052")).toBeVisible();
    expect(screen.getByText("Aicha")).toBeVisible();
  });

  it("funds the box from the stock, once, with what the box will hold", async () => {
    const user = userEvent.setup();
    openAt("/fr/refining-box/projects/3");

    await user.click(await screen.findByRole("link", { name: text.fund.button }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByLabelText(text.fund.quantity), "100");
    expect(dialog.getByText(text.fund.after).nextElementSibling).toHaveTextContent(grams("550,5"));
    await user.type(dialog.getByLabelText(text.fields.note), "Pour la semaine");
    await user.click(dialog.getByRole("button", { name: text.fund.submit }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent).toEqual([
      {
        body: { project: 3, quantity: "100.000", note: "Pour la semaine" },
        key: expect.any(String),
      },
    ]);
  });

  it("refuses an empty quantity, and shows the backend's refusal when the stock is short", async () => {
    server.use(
      http.post(`${API}/refining-boxes/fund/`, () =>
        HttpResponse.json({ quantity: ["Il ne reste que 20 g en stock."] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/refining-box/projects/3?fund=1");

    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: text.fund.submit }));
    expect(await dialog.findByText(text.fund.quantityInvalid)).toBeVisible();

    await user.type(dialog.getByLabelText(text.fund.quantity), "100");
    await user.click(dialog.getByRole("button", { name: text.fund.submit }));
    expect(await dialog.findByText("Il ne reste que 20 g en stock.")).toBeVisible();
  });

  it("shows the box to a grinder without a way to fund it", async () => {
    openAt("/fr/refining-box/projects/3?fund=1", grinder);

    expect(await screen.findByText(text.types.taken)).toBeVisible();
    expect(screen.queryByRole("link", { name: text.fund.button })).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
