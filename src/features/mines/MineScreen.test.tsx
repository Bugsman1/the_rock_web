import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { account, API, common, openAt, server, serveMines, text, viewOnly } from "./minesTesting";
import type { Sent } from "./minesTesting";

const sent: Sent[] = [];
serveMines(sent);

const money = (amount: number) => formatMoney(amount, "fr");
const writes = () => sent.filter((request) => request.method !== "GET");

describe("MineScreen statement", () => {
  it("shows the mine's coordinates, its balances and each line", async () => {
    openAt("/fr/mines/3?from=2026-12-01&to=2026-12-31");

    expect(await screen.findByRole("heading", { name: "Mine de Tasiast" })).toBeVisible();
    expect(screen.getByText("20.5675, -15.54")).toBeVisible();
    expect(screen.getByText(account.statement.closing).nextSibling?.textContent).toBe(money(8000));
    const guard = screen.getByText("Gardiennage").closest("tr");
    expect(guard?.textContent).toContain("Décembre");
    expect(guard?.textContent).toContain(money(12000));
    expect(sent[0]?.query).toBe("?date__gte=2026-12-01&date__lte=2026-12-31");
  });

  it("previews the statement as a PDF in the interface's language", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/mines/3/statement/pdf/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", { headers: { "Content-Type": "application/pdf" } });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:mine");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt("/fr/mines/3");

    await user.click(await screen.findByRole("button", { name: account.statement.pdfLabel }));

    expect(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    ).toBeVisible();
    expect(requested?.searchParams.get("lang")).toBe("fr");
  });
});

describe("MineScreen changes", () => {
  it("records an expense of the mine", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines/3?add=expense");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.expenseTitle }),
    );
    expect(dialog.queryByRole("option", { name: "Vente de minerai" })).toBeNull();
    await user.selectOptions(
      dialog.getByLabelText(account.transactions.fields.category),
      "Gardiennage",
    );
    await user.type(dialog.getByLabelText(account.transactions.fields.amount), "3500");
    await user.click(dialog.getByRole("button", { name: account.transactions.create }));

    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: "POST",
          path: "/mine-transactions/",
          query: "",
          body: {
            mine: 3,
            category: 4,
            amount: "3500",
            transaction_date: expect.any(String),
            description: "",
            project: 9,
          },
          key: expect.any(String),
        },
      ]),
    );
  });

  it("shows the project of a new expense read-only, and none on an income", async () => {
    openAt("/fr/mines/3?add=expense");

    const field = await screen.findByLabelText(account.transactions.fields.project);
    await waitFor(() => expect(field).toHaveValue("Zouérat 9"));
    expect(field).toHaveAttribute("readonly");
  });

  it("leaves the project empty, never its id, when its name cannot be read", async () => {
    server.use(http.get(`${API}/projects/9/`, () => new HttpResponse(null, { status: 403 })));
    openAt("/fr/mines/3?add=expense");

    expect(await screen.findByLabelText(account.transactions.fields.project)).toHaveValue("");
  });

  it("sends no project with an income", async () => {
    openAt("/fr/mines/3?add=income");

    await screen.findByRole("dialog", { name: account.transactions.incomeTitle });
    expect(screen.queryByLabelText(account.transactions.fields.project)).toBeNull();
  });

  it("keeps the project an expense already has", async () => {
    openAt("/fr/mines/3?transaction=21");

    expect(await screen.findByLabelText(account.transactions.fields.project)).toHaveValue(
      "Zouérat",
    );
    expect(screen.getByRole("cell", { name: "Zouérat", hidden: true })).toBeInTheDocument();
  });

  it("shows why the backend refuses to change an expense already reviewed", async () => {
    const user = userEvent.setup();
    server.use(
      http.patch(`${API}/mine-transactions/21/`, () =>
        HttpResponse.json(["Déjà approuvée."], { status: 400 }),
      ),
    );
    openAt("/fr/mines/3?transaction=21");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.editTitle }),
    );
    await user.click(dialog.getByRole("button", { name: account.save }));

    expect(await dialog.findByText("Déjà approuvée.")).toBeVisible();
  });

  it("adds a mine category of the movement's type", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines/3?add=expense");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.expenseTitle }),
    );
    await user.click(dialog.getByRole("button", { name: messages.cash.categories.addCategory }));
    await user.type(dialog.getByLabelText(messages.cash.categories.fields.name), "Carburant");
    await user.click(dialog.getByRole("button", { name: messages.cash.categories.add }));

    await waitFor(() =>
      expect(dialog.getByLabelText(account.transactions.fields.category)).toHaveValue("5"),
    );
    expect(writes()[0]?.path).toBe("/mine-categories/");
  });

  it("changes the mine's coordinates", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines/3?edit=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    await user.clear(dialog.getByLabelText(text.fields.longitude));
    await user.type(dialog.getByLabelText(text.fields.longitude), "-15.6");
    await user.click(dialog.getByRole("button", { name: text.form.save }));

    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: "PATCH",
          path: "/mines/3/",
          query: "",
          body: {
            name: "Mine de Tasiast",
            latitude: "20.567500",
            longitude: "-15.600000",
            opening_balance: "0",
          },
          key: null,
        },
      ]),
    );
  });

  it("deletes a line after confirmation", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines/3?deleteTransaction=21");

    const dialog = within(
      await screen.findByRole("dialog", { name: account.transactions.removeTitle }),
    );
    expect(writes()).toEqual([]);
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() => expect(writes()[0]?.path).toBe("/mine-transactions/21/"));
  });

  it("deletes the mine after confirmation and goes back to the list", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/mines/3?delete=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/mines"));
    expect(writes()).toEqual([
      { method: "DELETE", path: "/mines/3/", query: "", body: undefined, key: null },
    ]);
  });

  it("shows why the backend refuses to delete a mine with movements", async () => {
    server.use(
      http.delete(`${API}/mines/3/`, () =>
        HttpResponse.json({ detail: "Cette mine a des opérations." }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/mines/3?delete=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    expect(await dialog.findByText("Cette mine a des opérations.")).toBeVisible();
  });

  it("offers no change to a role that can only view", async () => {
    openAt("/fr/mines/3?add=expense", viewOnly);

    expect(await screen.findByText("Gardiennage")).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("link", { name: account.transactions.addExpense })).toBeNull();
    expect(screen.queryByRole("link", { name: /Modifier/ })).toBeNull();
  });
});
