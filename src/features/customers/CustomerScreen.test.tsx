import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import type { Access } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { CustomerScreen, customerLoader } from "./CustomerScreen";

const API = `${window.location.origin}/api/v1`;
const server = setupServer();
const text = messages.customers.debts;
const allRights: Access = { ...noAccess, superuser: true };

const stamps = { created_at: "2026-10-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z" };

const openBalance = {
  customer: 7,
  customer_name: "Ahmed",
  customer_phone: "+22222411830",
  project: 3,
  project_name: "Zouérat 1",
  total_amount: "50000.00",
  paid_amount: "20000.00",
  remaining_amount: "30000.00",
  status: "partially_paid",
};

const paidBalance = {
  ...openBalance,
  project: 4,
  project_name: "Sfariyat 1",
  total_amount: "8000.00",
  paid_amount: "8000.00",
  remaining_amount: "0.00",
  status: "paid",
};

let posted: { path: string; body: unknown; key: string | null }[] = [];
let historyAsked: string | null = null;

function recordPost(path: string) {
  return http.post(`${API}/${path}/`, async ({ request }) => {
    posted.push({
      path,
      body: await request.json(),
      key: request.headers.get("Idempotency-Key"),
    });
    return HttpResponse.json({}, { status: 201 });
  });
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  posted = [];
  historyAsked = null;
  server.use(
    http.get(`${API}/projects/`, () =>
      HttpResponse.json({
        count: 2,
        results: [
          { id: 3, name: "Zouérat 1", site: "zouerat", status: "active", capital: "0.00" },
          { id: 4, name: "Sfariyat 1", site: "sfariyat", status: "active", capital: "0.00" },
        ],
      }),
    ),
    http.get(`${API}/customers/7/`, () =>
      HttpResponse.json({
        id: 7,
        full_name: "Ahmed",
        phone: "+22222411830",
        is_active: true,
        ...stamps,
      }),
    ),
    http.get(`${API}/customer-debts/balances/`, ({ request }) =>
      new URL(request.url).searchParams.get("customer") === "7"
        ? HttpResponse.json([openBalance, paidBalance])
        : HttpResponse.json([]),
    ),
    http.get(`${API}/customers/7/losses/`, () =>
      HttpResponse.json({
        losses: [
          {
            settlement: 4,
            settlement_number: "STL-2026-00004",
            project: 3,
            project_name: "Zouérat 1",
            date: "2026-11-10",
            shipment: 52,
            shipment_number: "SHP-00052",
            arrival_date: "2026-11-01",
            returned_at: "2026-11-12T09:00:00Z",
            total_cost: "30000.00",
            return_amount: "22000.00",
            loss: "8000.00",
          },
        ],
        total_cost: "30000.00",
        total_return: "22000.00",
        total_loss: "8000.00",
      }),
    ),
    http.get(`${API}/customer-debts/history/`, ({ request }) => {
      historyAsked = new URL(request.url).search;
      return HttpResponse.json([
        {
          type: "payment",
          id: 4,
          debt: null,
          debt_description: null,
          date: "2026-10-03T10:00:00Z",
          amount: "20000.00",
          text: "Premier versement",
          created_by_name: "Aicha",
          recorded_at: "2026-10-03T10:00:00Z",
          balance: "30000.00",
        },
        {
          type: "debt",
          id: 12,
          debt: 12,
          debt_description: "Avance en espèces",
          date: "2026-10-01T08:00:00Z",
          amount: "50000.00",
          text: "Avance en espèces",
          created_by_name: "Sidi",
          recorded_at: "2026-10-01T08:00:00Z",
          balance: "50000.00",
        },
      ]);
    }),
    recordPost("customer-debts"),
    recordPost("debt-payments"),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function openAt(path: string, access: Access = allRights) {
  const router = createMemoryRouter(
    [{ path: "/:locale/customers/:customer", loader: customerLoader, element: <CustomerScreen /> }],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <AccessContext value={access}>
        <RouterProvider router={router} />
      </AccessContext>
    </IntlProvider>,
  );
}

const money = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");

function actionLabel(action: "add" | "decrease" | "payOff", project: string) {
  return text.actions.label.replace("{action}", text.actions[action]).replace("{project}", project);
}

async function openedBalance() {
  return within(await screen.findByRole("dialog", { name: "Zouérat 1" }));
}

describe("CustomerScreen", () => {
  it("shows the client's debt in each project with its amounts, status and actions", async () => {
    openAt("/fr/customers/7");

    expect(await screen.findByRole("heading", { name: "Ahmed" })).toBeVisible();
    const row = screen.getByRole("link", { name: "Zouérat 1" }).closest("tr");
    if (row === null) throw new Error("no debt row");

    expect(row).toHaveTextContent(money(50000));
    expect(row).toHaveTextContent(money(20000));
    expect(row).toHaveTextContent(money(30000));
    expect(row).toHaveTextContent(text.status.partially_paid);
    expect(screen.getByRole("columnheader", { name: text.columns.actions })).toBeVisible();
    expect(screen.getByRole("link", { name: "Zouérat 1" })).toHaveAttribute(
      "href",
      "/fr/customers/7?project=3",
    );
    expect(screen.getByRole("link", { name: actionLabel("payOff", "Zouérat 1") })).toHaveAttribute(
      "href",
      "/fr/customers/7?project=3&action=payOff",
    );
  });

  it("narrows the debts to the chosen statuses", async () => {
    const user = userEvent.setup();
    openAt("/fr/customers/7");

    await screen.findByRole("link", { name: "Zouérat 1" });
    const choose = async (...names: readonly string[]) => {
      if (screen.queryByRole("region", { name: messages.filters.button }) === null) {
        await user.click(screen.getByRole("button", { name: new RegExp(messages.filters.button) }));
      }
      await user.click(screen.getByRole("button", { name: text.columns.status }));
      for (const name of names) {
        await user.click(screen.getByRole("checkbox", { name }));
      }
      await user.click(
        screen.getByRole("button", {
          name: new RegExp(messages.filters.show.split(" (")[0] ?? ""),
        }),
      );
    };

    await choose(text.status.paid);
    expect(screen.getByRole("link", { name: "Sfariyat 1" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Zouérat 1" })).toBeNull();

    await choose(text.status.paid, text.status.open, text.status.partially_paid);
    expect(screen.getByRole("link", { name: "Zouérat 1" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Sfariyat 1" })).toBeNull();
  });

  it("opens a project's debt history, newest first, with who recorded each line", async () => {
    openAt("/fr/customers/7?project=3");
    const dialog = await openedBalance();

    expect(historyAsked).toBe("?customer=7&project=3");
    const lines = dialog.getAllByRole("row").slice(1);
    expect(lines[0]).toHaveTextContent("Premier versement");
    expect(lines[0]).toHaveTextContent(`−${money(20000)}`);
    expect(lines[0]).toHaveTextContent(money(30000));
    expect(lines[0]).toHaveTextContent("Aicha");
    expect(lines[1]).toHaveTextContent(text.history.debt);
    expect(lines[1]).toHaveTextContent(`+${money(50000)}`);
  });

  it("ignores a project the client has no debt in", async () => {
    openAt("/fr/customers/7?project=9&action=decrease");

    await screen.findByRole("link", { name: "Zouérat 1" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(historyAsked).toBeNull();
  });

  it("adds a debt to a project from its row, sent once under its own key, then closes", async () => {
    const user = userEvent.setup();
    openAt("/fr/customers/7");

    await user.click(await screen.findByRole("link", { name: actionLabel("add", "Zouérat 1") }));
    const dialog = within(await screen.findByRole("dialog", { name: text.form.addTitle }));
    expect(dialog.getByLabelText(messages.common.project)).toHaveValue("3");
    await user.type(dialog.getByLabelText(text.form.amount, { exact: false }), "5000");
    await user.type(dialog.getByLabelText(text.form.description, { exact: false }), "Gasoil");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      path: "customer-debts",
      body: { customer: 7, project: 3, description: "Gasoil", original_amount: "5000" },
    });
    expect(posted[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: text.form.addTitle })).not.toBeInTheDocument();
    });
  });

  it("decreases a project's debt but never by more than what is left", async () => {
    const user = userEvent.setup();
    openAt("/fr/customers/7?project=3&action=decrease");
    const dialog = within(await screen.findByRole("dialog", { name: text.form.decreaseTitle }));

    expect(dialog.queryByLabelText(messages.common.project)).toBeNull();
    await user.type(dialog.getByLabelText(text.form.amount, { exact: false }), "30001");
    await user.click(dialog.getByRole("button", { name: text.form.decrease }));

    expect(
      await dialog.findByText(text.form.amountTooHigh.replace("{amount}", money(30000))),
    ).toBeVisible();
    expect(posted).toHaveLength(0);

    await user.clear(dialog.getByLabelText(text.form.amount, { exact: false }));
    await user.type(dialog.getByLabelText(text.form.amount, { exact: false }), "10000");
    await user.type(dialog.getByLabelText(text.form.notes), "Deuxième versement");
    await user.click(dialog.getByRole("button", { name: text.form.decrease }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      path: "debt-payments",
      body: { customer: 7, project: 3, amount: "10000", notes: "Deuxième versement" },
    });
  });

  it("shows the backend's refusal of a payment on the amount", async () => {
    server.use(
      http.post(`${API}/debt-payments/`, () =>
        HttpResponse.json({ customer: ["Rien à payer dans ce projet."] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/customers/7?project=3&action=decrease");
    const dialog = within(await screen.findByRole("dialog", { name: text.form.decreaseTitle }));

    await user.type(dialog.getByLabelText(text.form.amount, { exact: false }), "100");
    await user.click(dialog.getByRole("button", { name: text.form.decrease }));

    expect(await dialog.findByText("Rien à payer dans ce projet.")).toBeVisible();
  });

  it("records the whole remaining amount when the project's debt is paid in full", async () => {
    const user = userEvent.setup();
    openAt("/fr/customers/7?project=3&action=payOff");
    const dialog = within(await screen.findByRole("dialog", { name: text.form.payOffTitle }));

    expect(dialog.getByText(money(30000))).toBeVisible();
    await user.type(dialog.getByLabelText(text.form.notes), "Soldé en espèces");
    await user.click(dialog.getByRole("button", { name: text.form.payOff }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      path: "debt-payments",
      body: { customer: 7, project: 3, amount: "30000", notes: "Soldé en espèces" },
    });
  });

  it("offers only a new debt in a project that is fully paid", async () => {
    openAt("/fr/customers/7?project=4&action=decrease");

    expect(
      await screen.findByRole("link", { name: actionLabel("add", "Sfariyat 1") }),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: actionLabel("decrease", "Sfariyat 1") })).toBeNull();
    expect(screen.queryByRole("link", { name: actionLabel("payOff", "Sfariyat 1") })).toBeNull();
    expect(screen.queryByRole("dialog", { name: text.form.decreaseTitle })).not.toBeInTheDocument();
  });

  it("adds a debt to a project, its amount first, then its note", async () => {
    const user = userEvent.setup();
    openAt("/fr/customers/7?new=1");
    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));

    expect(
      dialog
        .getByLabelText(text.form.amount, { exact: false })
        .compareDocumentPosition(dialog.getByLabelText(text.form.description, { exact: false })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await user.click(dialog.getByRole("button", { name: text.form.create }));
    expect(await dialog.findAllByText(messages.common.validation.required)).toHaveLength(2);

    await user.type(dialog.getByLabelText(text.form.description, { exact: false }), "Gasoil");
    await user.type(dialog.getByLabelText(text.form.amount, { exact: false }), "12000");
    await user.selectOptions(dialog.getByLabelText(messages.common.project), "4");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      path: "customer-debts",
      body: { customer: 7, project: 4, description: "Gasoil", original_amount: "12000" },
    });
  });

  it("lists what the client's shipments cost us apart from the debts", async () => {
    openAt("/fr/customers/7");

    const losses = within(
      (await screen.findByRole("heading", { name: messages.customers.losses.title })).closest(
        "section",
      ) ?? document.body,
    );
    expect(losses.getByText("SHP-00052")).toBeVisible();
    expect(losses.getByRole("row", { name: /Total/ })).toHaveTextContent(money(8000));
  });

  it("shows a view-only role the debts with no way to change them", async () => {
    openAt("/fr/customers/7?project=3", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([
        { module: "customers", can_view: true },
        { module: "debts", can_view: true },
      ]),
    });

    expect(await openedBalance()).toBeTruthy();
    expect(screen.queryByRole("link", { name: actionLabel("add", "Zouérat 1") })).toBeNull();
    expect(screen.queryByRole("link", { name: text.add })).toBeNull();
  });
});
