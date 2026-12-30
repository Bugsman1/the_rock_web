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
  common,
  server,
  serveAccounting,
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

  it("heads a negative net as a net loss, without its minus", async () => {
    server.use(
      http.get(`${API}/accounting/summary/`, () =>
        HttpResponse.json([
          {
            project: 3,
            project_name: "Zouérat 1",
            total_income: "10000.00",
            total_expense: "13000.00",
            net_profit: "-3000.00",
            total_returns: "0.00",
            total_losses: "0.00",
            total_profits: "0.00",
            receivables: "0.00",
            payables: "0.00",
            supplier_advances: "0.00",
            capital: "0.00",
            cash_balance: "-3000.00",
            unapproved_transactions: 0,
          },
        ]),
      ),
    );
    openAt(`/fr/accounting/projects/3?${period}`);

    const summary = await panelOnceShown(text.summary);
    expect(summary.queryByRole("columnheader", { name: text.netProfit })).toBeNull();
    const headers = summary.getAllByRole("columnheader").map((cell) => cell.textContent);
    const cells = summary.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells[headers.indexOf(text.netLoss)]).toBe(formatMoney(3000, "fr"));
  });

  it("searches the movements to approve by client, shipment or refiner", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const search = await screen.findByRole("searchbox", {
      name: common.searchIn.replace("{list}", text.approval.title),
    });
    await user.type(search, "SHP-12");

    await waitFor(() => expect(asked.pending?.get("search")).toBe("SHP-12"));
    expect(asked.pending?.get("status")).toBe("pending");
    expect(asked.pending?.get("project")).toBe("3");
  });

  it("says when no movement to approve matches the search", async () => {
    server.use(http.get(`${API}/cash-transactions/`, () => page([])));
    openAt(`/fr/accounting/projects/3?${period}&q=Inconnu`);

    expect(await screen.findByText(common.noMatch)).toBeVisible();
    expect(screen.getByRole("searchbox")).toHaveValue("Inconnu");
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
