import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { http, HttpResponse } from "msw";
import {
  API,
  apiStatement,
  common,
  openAt,
  server,
  serveVehicles,
  text,
  viewOnly,
} from "./vehiclesTesting";
import type { Sent } from "./vehiclesTesting";

const sent: Sent[] = [];
serveVehicles(sent);

const account = messages.account;
const money = (amount: number) => formatMoney(amount, "fr");
const writes = () => sent.filter((request) => request.method !== "GET");

describe("VehicleScreen statement", () => {
  it("shows the backend's balances and each line with the balance after it", async () => {
    openAt("/fr/vehicles/7");

    expect(await screen.findByRole("heading", { name: "Toyota Hilux" })).toBeVisible();
    expect(screen.getByText(account.statement.opening).nextSibling?.textContent).toBe(money(10000));
    expect(screen.getByText(account.statement.closing).nextSibling?.textContent).toBe(money(18000));

    const fuel = screen.getByText("Carburant").closest("tr");
    expect(fuel?.textContent).toContain("Plein");
    expect(fuel?.textContent).toContain(money(12000));
    expect(fuel?.textContent).toContain(money(18000));
  });

  it("asks the statement of the period in the address", async () => {
    openAt("/fr/vehicles/7?from=2026-12-01&to=2026-12-31");

    await screen.findByText("Carburant");
    expect(sent[0]?.query).toBe("?date__gte=2026-12-01&date__lte=2026-12-31");
  });
});

describe("VehicleScreen movements", () => {
  it("records an expense in one of the expense categories", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles/7?add=expense");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.expenseTitle }),
    );
    expect(dialog.queryByRole("option", { name: "Location" })).toBeNull();
    await user.selectOptions(
      dialog.getByLabelText(account.transactions.fields.category),
      "Carburant",
    );
    await user.type(dialog.getByLabelText(account.transactions.fields.amount), "3500");
    await user.type(dialog.getByLabelText(account.transactions.fields.description), "Vidange");
    await user.click(dialog.getByRole("button", { name: account.transactions.create }));

    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: "POST",
          path: "/vehicle-transactions/",
          query: "",
          body: {
            vehicle: 7,
            category: 4,
            amount: "3500",
            transaction_date: expect.any(String),
            description: "Vidange",
            project: 9,
          },
          key: expect.any(String),
        },
      ]),
    );
  });

  it("adds a category of the movement's type and picks it", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles/7?add=expense");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.expenseTitle }),
    );
    await user.click(dialog.getByRole("button", { name: messages.cash.categories.addCategory }));
    await user.type(dialog.getByLabelText(messages.cash.categories.fields.name), "Pneus");
    await user.click(dialog.getByRole("button", { name: messages.cash.categories.add }));

    await waitFor(() =>
      expect(dialog.getByLabelText(account.transactions.fields.category)).toHaveValue("5"),
    );
    expect(writes()).toEqual([
      {
        method: "POST",
        path: "/vehicle-categories/",
        query: "",
        body: { name: "Pneus", transaction_type: "expense" },
        key: expect.any(String),
      },
    ]);
  });

  it("requires a category and an amount", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles/7?add=income");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.incomeTitle }),
    );
    await user.click(dialog.getByRole("button", { name: account.transactions.create }));

    expect(await dialog.findByText(common.validation.required)).toBeVisible();
    expect(dialog.getByText(account.amountInvalid)).toBeVisible();
    expect(writes()).toEqual([]);
  });

  it("changes a line from its saved values", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles/7?transaction=21");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.editTitle }),
    );
    expect(dialog.getByLabelText(account.transactions.fields.category)).toHaveValue("4");
    await user.clear(dialog.getByLabelText(account.transactions.fields.amount));
    await user.type(dialog.getByLabelText(account.transactions.fields.amount), "13000");
    await user.click(dialog.getByRole("button", { name: account.save }));

    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: "PATCH",
          path: "/vehicle-transactions/21/",
          query: "",
          body: {
            vehicle: 7,
            category: 4,
            amount: "13000",
            transaction_date: "2026-12-10T09:00:00.000Z",
            description: "Plein",
          },
          key: null,
        },
      ]),
    );
  });

  it("deletes a line after confirmation", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles/7?deleteTransaction=21");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.removeTitle }),
    );
    expect(writes()).toEqual([]);
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: "DELETE",
          path: "/vehicle-transactions/21/",
          query: "",
          body: undefined,
          key: null,
        },
      ]),
    );
  });

  it("deletes the vehicle after confirmation and goes back to the list", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/vehicles/7?delete=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/vehicles"));
    expect(writes()).toEqual([
      { method: "DELETE", path: "/vehicles/7/", query: "", body: undefined, key: null },
    ]);
  });

  it("offers no change to an income that comes from a shipment's payment", async () => {
    const [fromShipment, byHand] = apiStatement.transactions;
    server.use(
      http.get(`${API}/vehicles/7/statement/`, () =>
        HttpResponse.json({
          ...apiStatement,
          transactions: [{ ...fromShipment, shipment_payment: 12 }, byHand],
        }),
      ),
    );
    openAt("/fr/vehicles/7");

    const income = (await screen.findByText("Location")).closest("tr");
    const fuel = screen.getByText("Carburant").closest("tr");
    expect(income?.querySelectorAll("a")).toHaveLength(0);
    expect(fuel?.querySelectorAll("a")).toHaveLength(2);
  });

  it("offers no change to a role that can only view", async () => {
    openAt("/fr/vehicles/7?add=expense", viewOnly);

    expect(await screen.findByText("Carburant")).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("link", { name: account.transactions.addExpense })).toBeNull();
    expect(screen.queryByRole("link", { name: /Modifier/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Supprimer/ })).toBeNull();
  });
});
