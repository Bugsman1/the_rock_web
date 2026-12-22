import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { noAccess } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { CustomerScreen, customerLoader } from "./CustomerScreen";
import { CustomerStatementScreen, customerStatementLoader } from "./CustomerStatementScreen";
import {
  apiCustomer,
  apiStatement,
  CUSTOMERS_URL,
  server,
  serveCustomers,
} from "./customersTesting";

const text = messages.customers.statement;
const totals = messages.account.statement;
const title = text.title.replace("{name}", "Ahmed");
const money = (amount: number) => formatMoney(amount, "fr");

serveCustomers();
beforeEach(() => {
  server.use(
    http.get(`${CUSTOMERS_URL}7/`, () => HttpResponse.json(apiCustomer)),
    http.get(`${CUSTOMERS_URL}7/statement/`, () => HttpResponse.json(apiStatement)),
  );
});

function openAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/:locale",
        children: [
          { path: "customers/:customer", loader: customerLoader, element: <CustomerScreen /> },
          {
            path: "customers/:customer/statement",
            loader: customerStatementLoader,
            element: <CustomerStatementScreen />,
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <AccessContext value={{ ...noAccess, superuser: true }}>
        <RouterProvider router={router} />
      </AccessContext>
    </IntlProvider>,
  );

  return router;
}

describe("CustomerStatementScreen", () => {
  it("opens from the customer page", async () => {
    server.use(
      http.get(`${window.location.origin}/api/v1/customer-debts/balances/`, () =>
        HttpResponse.json([]),
      ),
      http.get(`${CUSTOMERS_URL}7/losses/`, () =>
        HttpResponse.json({
          losses: [],
          total_cost: "0.00",
          total_return: "0.00",
          total_loss: "0.00",
        }),
      ),
    );
    const user = userEvent.setup();
    const router = openAt("/fr/customers/7");

    await user.click(await screen.findByRole("link", { name: text.open }));

    expect(await screen.findByRole("heading", { name: title })).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/customers/7/statement");
  });

  it("shows the period's balances, debts, payments and settlements as the backend computed them", async () => {
    openAt("/fr/customers/7/statement");

    expect(await screen.findByRole("heading", { name: title })).toBeVisible();
    expect(screen.getByText(totals.opening).nextElementSibling?.textContent).toBe(money(5000));
    expect(screen.getByText(totals.closing).nextElementSibling?.textContent).toBe(money(25000));
    expect(screen.getByText(text.statuses.owed)).toBeVisible();
    expect(screen.getByText("Carburant")).toBeVisible();
    expect(screen.getByText("STL-00012")).toBeVisible();
    expect(screen.getByText(money(-500))).toBeVisible();
  });

  it("asks the backend for the chosen period", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${CUSTOMERS_URL}7/statement/`, ({ request }) => {
        requested = new URL(request.url);
        return HttpResponse.json(apiStatement);
      }),
    );
    openAt("/fr/customers/7/statement?from=2026-10-01&to=2026-10-31");

    expect(await screen.findByRole("heading", { name: title })).toBeVisible();
    expect(requested?.searchParams.get("date__gte")).toBe("2026-10-01");
    expect(requested?.searchParams.get("date__lte")).toBe("2026-10-31");
  });

  it("prints the statement as a PDF in the interface's language", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${CUSTOMERS_URL}7/statement/pdf/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", { headers: { "Content-Type": "application/pdf" } });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:statement");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt("/fr/customers/7/statement?from=2026-10-01");

    await user.click(await screen.findByRole("button", { name: totals.pdfLabel }));

    expect(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    ).toBeVisible();
    expect(requested?.searchParams.get("lang")).toBe("fr");
    expect(requested?.searchParams.get("date__gte")).toBe("2026-10-01");
  });

  it("says when the PDF could not be downloaded", async () => {
    server.use(
      http.get(`${CUSTOMERS_URL}7/statement/pdf/`, () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    openAt("/fr/customers/7/statement");

    await user.click(await screen.findByRole("button", { name: totals.pdfLabel }));

    await waitFor(() => expect(screen.getByText(totals.pdfFailed)).toBeVisible());
  });
});
