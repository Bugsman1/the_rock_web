import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { isConnectionLost } from "@/lib/api/connection";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import {
  API,
  openAt,
  page,
  pendingExpense,
  profitLoss,
  server,
  serveAccounting,
  settlement,
  shipmentReturn,
  text,
} from "./accountingTesting";
import type { Asked, Sent } from "./accountingTesting";

const asked: Asked = {};
const sent: Sent[] = [];
serveAccounting(asked, sent);

const period = "from=2026-11-01&to=2026-11-30";
const money = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");

async function openTab(name: string) {
  await userEvent.setup().click(await screen.findByRole("tab", { name }));
}

function panel(title: string) {
  return within(screen.getByRole("heading", { name: title }).closest("section") ?? document.body);
}

async function panelOnceShown(title: string) {
  await screen.findByRole("heading", { name: title });
  return panel(title);
}

describe("AccountingProjectScreen review", () => {
  it("lists the project's movements waiting for approval and approves one", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    await screen.findByRole("heading", { name: text.approval.title });
    expect(asked.pending?.get("project")).toBe("3");
    expect(asked.pending?.get("status")).toBe("pending");
    const pending = panel(text.approval.title);
    expect(pending.getByText("Sidi Fournitures")).toBeVisible();

    await user.click(pending.getByRole("button", { name: /Approuver le mouvement/ }));

    await waitFor(() =>
      expect(sent).toEqual([
        { method: "POST", path: "/cash-transactions/9/approve/", body: undefined },
      ]),
    );
  });

  it("approves several movements in a row, cancelling each reload the next approval replaces", async () => {
    const user = userEvent.setup();
    let approved: string[] = [];
    const reloads: Request[] = [];
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`${API}/cash-transactions/`, () =>
        page(
          [
            { ...pendingExpense, id: 9, transaction_date: "2026-11-12T09:30:00Z" },
            { ...pendingExpense, id: 10, transaction_date: "2026-11-13T09:30:00Z" },
          ].filter(({ id }) => !approved.includes(String(id))),
        ),
      ),
      http.post(`${API}/cash-transactions/:id/approve/`, ({ params }) => {
        approved = [...approved, String(params.id)];
        return HttpResponse.json({});
      }),
      http.get(`${API}/accounting/profit-loss/`, async ({ request }) => {
        if (approved.length > 0) {
          reloads.push(request);
          await released;
        }
        return HttpResponse.json(profitLoss);
      }),
    );
    openAt(`/fr/accounting/projects/3?${period}`);
    await screen.findByRole("heading", { name: text.approval.title });
    const pending = panel(text.approval.title);

    await user.click(pending.getByRole("button", { name: /mouvement du 12/ }));
    await waitFor(() => expect(reloads).toHaveLength(1));
    await user.click(pending.getByRole("button", { name: /mouvement du 13/ }));
    await waitFor(() => expect(reloads).toHaveLength(2));
    release();

    expect(await screen.findByText(text.approval.empty)).toBeVisible();
    expect(approved).toEqual(["9", "10"]);
    expect(reloads.map((request) => request.signal.aborted)).toEqual([true, false]);
    expect(isConnectionLost()).toBe(false);
  });

  it("lists a refiner's pay once, by its project cash expense", async () => {
    const pay = {
      ...pendingExpense,
      source: "refining" as const,
      category: "refiners_pay" as const,
      supplier: null,
      supplier_name: "",
    };
    server.use(
      http.get(`${API}/cash-transactions/`, () =>
        page([
          { ...pay, id: 21, cash_box: "project", amount: "4000.00" },
          { ...pay, id: 22, cash_box: "refiners", transaction_type: "income", amount: "4000.00" },
        ]),
      ),
    );
    openAt(`/fr/accounting/projects/3?${period}`);

    await screen.findByRole("heading", { name: text.approval.title });
    const pending = panel(text.approval.title);

    expect(pending.getAllByRole("button", { name: /Approuver le mouvement/ })).toHaveLength(1);
    expect(pending.getByText(money(4000), { exact: false })).toBeVisible();
  });

  it("shows an empty summary when the backend has no row for the project", async () => {
    server.use(http.get(`${API}/accounting/summary/`, () => HttpResponse.json([])));
    openAt(`/fr/accounting/projects/3?${period}`);

    expect((await panelOnceShown(text.summary)).getByText(text.summaryEmpty)).toBeVisible();
  });

  it("rejects a movement only once confirmed", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}&reject=9`);

    const dialog = within(await screen.findByRole("dialog", { name: text.approval.rejectTitle }));
    expect(dialog.getByText(/Carburant/)).toBeVisible();
    expect(sent).toEqual([]);

    await user.click(dialog.getByRole("button", { name: text.approval.reject }));

    await waitFor(() =>
      expect(sent).toEqual([
        { method: "POST", path: "/cash-transactions/9/reject/", body: undefined },
      ]),
    );
  });

  it("shows each return's client with its phone", async () => {
    openAt(`/fr/accounting/projects/3?${period}`);

    await openTab(text.returns);
    await screen.findByRole("heading", { name: text.shipmentReturns.title });
    const returns = panel(text.shipmentReturns.title);
    expect(returns.getByRole("columnheader", { name: text.shipmentReturns.phone })).toBeVisible();
    const [first] = returns.getAllByRole("row").slice(1);
    expect(first).toHaveTextContent("Ahmed");
    expect(first).toHaveTextContent("+222 22 41 18 30");
  });

  it("shows the profit of a return above its cost and the status of its income", async () => {
    server.use(
      http.get(`${API}/settlements/`, () =>
        page([
          {
            ...settlement,
            returns: [
              {
                ...shipmentReturn(54, "SHP-00054", "36000.00"),
                profit_cash_transaction: 41,
                profit_cash_status: "pending",
              },
            ],
          },
        ]),
      ),
    );
    openAt(`/fr/accounting/projects/3?${period}`);

    await openTab(text.returns);
    await screen.findByRole("heading", { name: text.shipmentReturns.title });
    const returns = panel(text.shipmentReturns.title);
    const headers = returns.getAllByRole("columnheader").map((cell) => cell.textContent);
    const [row] = returns.getAllByRole("row").slice(1);
    const cells = within(row ?? document.body)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);

    expect(cells[headers.indexOf(text.shipmentReturns.loss)]).toBe(formatMoney(0, "fr"));
    expect(cells[headers.indexOf(text.shipmentReturns.profit)]).toBe(formatMoney(6000, "fr"));
    expect(cells[headers.indexOf(text.shipmentReturns.profitStatus)]).toBe(
      messages.cash.statuses.pending,
    );
  });

  it("enters a shipment's return, above its cost too, never negative, and locks a rejected one", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    await openTab(text.returns);
    await screen.findByRole("heading", { name: text.shipmentReturns.title });
    const returns = panel(text.shipmentReturns.title);
    expect(returns.getAllByRole("link", { name: /Saisir le retour/ })).toHaveLength(1);
    expect(
      returns.getByRole("link", { name: "Modifier le retour de SHP-00053" }),
    ).toHaveTextContent("Modifier le retour");
    expect(returns.queryByRole("link", { name: /le retour de SHP-00055/ })).toBeNull();

    await user.click(returns.getByRole("link", { name: /Saisir le retour de SHP-00052/ }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Retour de l'expédition SHP-00052" }),
    );

    await user.type(dialog.getByLabelText(text.shipmentReturns.return), "-1");
    await user.click(dialog.getByRole("button", { name: text.shipmentReturns.save }));
    expect(await dialog.findByText(text.shipmentReturns.returnInvalid)).toBeVisible();
    expect(sent).toEqual([]);

    await user.clear(dialog.getByLabelText(text.shipmentReturns.return));
    await user.type(dialog.getByLabelText(text.shipmentReturns.return), "31000");
    await user.click(dialog.getByRole("button", { name: text.shipmentReturns.save }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "PATCH",
          path: "/settlements/4/shipments/52/return/",
          body: { return_amount: "31000" },
        },
      ]),
    );
  });

  it("shows what the project's customers owe and what it owes its suppliers", async () => {
    openAt(`/fr/accounting/projects/3?${period}`);

    await openTab(text.tabs.balances);
    await screen.findByRole("heading", { name: text.receivables.title });
    expect(asked.receivables?.get("project")).toBe("3");
    expect(asked.payables?.get("project")).toBe("3");
    expect(panel(text.receivables.title).getByRole("row", { name: /Total/ })).toHaveTextContent(
      money(12000),
    );
    expect(panel(text.payables.title).getByText("Sidi Fournitures")).toBeVisible();
    expect(panel(text.payables.advancesTitle).getByText(text.payables.advancesEmpty)).toBeVisible();
    expect(screen.queryByText(messages.common.saveFailed)).toBeNull();
  });
});
