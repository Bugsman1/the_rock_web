import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import { API, page, project } from "./cashTesting";
import { ParkStatementScreen, parkStatementLoader } from "./ParkStatementScreen";

const server = setupServer();
const text = messages.cash.parkStatement;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function open(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/fr/park-cash/projects/:project",
        loader: parkStatementLoader,
        element: <ParkStatementScreen />,
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <RouterProvider router={router} />
    </IntlProvider>,
  );
}

describe("ParkStatementScreen", () => {
  it("asks for the chosen park and dates and lists its movements", async () => {
    let asked: string | undefined;
    server.use(
      http.get(`${API}/projects/`, () =>
        page([{ ...project(3, "Zouérat 1", "zouerat"), has_unloading_parks: true }]),
      ),
      http.get(`${API}/cash-transactions/park-statement/`, ({ request }) => {
        asked = new URL(request.url).search;
        return HttpResponse.json({
          project: 3,
          project_name: "Zouérat 1",
          park: "west",
          balance: "5100.00",
          transactions: [
            {
              id: 1,
              transaction_date: "2026-10-11T08:30:00Z",
              transaction_type: "income",
              category: "unloading_earnings",
              category_name: "Revenus de déchargement",
              description: "SHP-00052",
              customer_name: "Sidi",
              amount: "5000.00",
            },
          ],
        });
      }),
    );

    open("/fr/park-cash/projects/3?park=west&from=2026-10-01");

    expect(
      await screen.findByRole("heading", {
        name: text.title.replace("{park}", messages.parks.west),
      }),
    ).toBeVisible();
    expect(screen.getByRole("cell", { name: "Revenus de déchargement" })).toBeVisible();
    expect(screen.getByRole("cell", { name: "Sidi" })).toBeVisible();
    expect(asked).toBe("?project=3&park=west&date__gte=2026-10-01");
  });

  it("keeps the page and loads only its figures when switching parks", async () => {
    server.use(
      http.get(`${API}/projects/`, () =>
        page([{ ...project(3, "Zouérat 1", "zouerat"), has_unloading_parks: true }]),
      ),
      http.get(`${API}/cash-transactions/park-statement/`, async ({ request }) => {
        if (new URL(request.url).searchParams.get("park") === "west") {
          await delay("infinite");
        }

        return HttpResponse.json({
          project: 3,
          project_name: "Zouérat 1",
          park: "east",
          balance: "0.00",
          transactions: [],
        });
      }),
    );
    const user = userEvent.setup();
    open("/fr/park-cash/projects/3");

    await user.click(await screen.findByRole("link", { name: messages.parks.west }));

    expect(screen.queryByText(text.empty)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.parks.east })).toBeVisible();
  });
});
