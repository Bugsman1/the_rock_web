import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { rightsFromApi } from "@/lib/access";
import messages from "@/messages/fr.json";
import {
  API,
  cardOf,
  cellsOf,
  decrease,
  initial,
  mercury,
  openAt,
  page,
  returned,
  server,
  serveInventory,
  taken,
  text,
} from "./inventoryTesting";

serveInventory();

function historyRows() {
  return cardOf(text.historyListTitle).getAllByRole("row");
}

describe("ResourceScreen", () => {
  it("shows the resource's quantities, its actions and every column of its history", async () => {
    openAt("/fr/inventory/resources/2");

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(screen.getByRole("link", { name: new RegExp(text.decrease) })).toHaveAttribute(
      "href",
      "/fr/inventory/resources/2?action=decrease",
    );
    expect(
      cardOf(text.historyListTitle)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      text.fields.changedAt,
      text.fields.changeType,
      text.fields.quantity,
      text.fields.quantityBefore,
      text.fields.quantityAfter,
      text.fields.loss,
      text.fields.price,
      text.fields.cash,
      text.fields.note,
      text.fields.changedBy,
    ]);
    expect(cellsOf(historyRows()[1])).toEqual([
      "12/10/2026 11:00",
      `${text.refiningChangeTypes.decrease}SH-4`,
      "1,5",
      "10",
      "8,5",
      "—",
      "—",
      "—",
      "Lot 4",
      "Aicha",
    ]);
    expect(cellsOf(historyRows()[2])).toEqual([
      "12/10/2026 08:00",
      text.changeTypes.initial,
      "10",
      "0",
      "10",
      "—",
      "—",
      "—",
      "—",
      "—",
    ]);
  });

  it("shows a purchase's price and the status of its cash payment", async () => {
    server.use(
      http.get(`${API}/resource-history/`, () =>
        page([
          {
            ...decrease,
            change_type: "increase",
            refining_operation: null,
            shipment_number: null,
            price: "300.00",
            paid_from_cash: true,
            cash_status: "pending",
          },
        ]),
      ),
    );
    openAt("/fr/inventory/resources/2");

    await screen.findByRole("heading", { name: "Mercure" });
    expect(cellsOf(historyRows()[1]).slice(6, 8)).toEqual(["300", messages.cash.statuses.pending]);
  });

  it("shows the mercury taken by a grinding and returned by its refining, with the loss", async () => {
    server.use(
      http.get(`${API}/resource-history/`, () => page([returned, taken, decrease, initial])),
    );
    openAt("/fr/inventory/resources/2");

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(cellsOf(historyRows()[1])).toEqual([
      "12/10/2026 10:00",
      `${text.changeTypes.returned}SH-4 · broyage 2`,
      "118,25",
      "380",
      "498,25",
      "1,75",
      "—",
      "—",
      "—",
      "Aicha",
    ]);
    expect(cellsOf(historyRows()[2])).toEqual([
      "12/10/2026 09:00",
      `${text.changeTypes.taken}SH-4 · broyage 2`,
      "120",
      "500",
      "380",
      "—",
      "—",
      "—",
      "—",
      "Aicha",
    ]);
  });

  it("shows more mercury returned than taken as a surplus, not a loss", async () => {
    server.use(
      http.get(`${API}/resource-history/`, () =>
        page([
          { ...returned, quantity: "125.000", quantity_after: "505.000", loss: "-5.000" },
          taken,
          initial,
        ]),
      ),
    );
    openAt("/fr/inventory/resources/2");

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(cellsOf(historyRows()[1])[5]).toBe(text.surplus.replace("{quantity}", "5"));
  });

  it("shows a view-only role the resource and its history with no way to change it", async () => {
    openAt("/fr/inventory/resources/2?action=increase", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([{ module: "inventory", can_view: true }]),
    });

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(cellsOf(historyRows()[1])[1]).toBe(`${text.refiningChangeTypes.decrease}SH-4`);
    expect(screen.queryByRole("link", { name: new RegExp(text.increase) })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: new RegExp(text.decrease) })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("decreases by a quantity and a note only, with no shipment to pick", async () => {
    openAt("/fr/inventory/resources/2?action=decrease");

    const dialog = within(await screen.findByRole("dialog", { name: "Diminuer Mercure" }));

    expect(dialog.getByLabelText(text.fields.quantity)).toBeVisible();
    expect(dialog.queryAllByRole("combobox")).toHaveLength(0);
  });

  it("lists the resource's suppliers and names the one on the quantity it delivered", async () => {
    server.use(
      http.get(`${API}/resources/2/`, () =>
        HttpResponse.json({
          ...mercury,
          suppliers: [
            { id: 5, name: "Sidi Fournitures" },
            { id: 6, name: "Ahmed Négoce" },
          ],
        }),
      ),
      http.get(`${API}/resource-history/`, () =>
        page([
          {
            ...decrease,
            id: 15,
            change_type: "delivered",
            refining_operation: null,
            shipment_number: null,
            supplier_delivery: 4,
            supplier_name: "Sidi Fournitures",
            note: "",
          },
        ]),
      ),
    );
    openAt("/fr/inventory/resources/2");

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(screen.getByText("Sidi Fournitures · Ahmed Négoce")).toBeVisible();
    expect(cellsOf(historyRows()[1])[1]).toBe(`${text.changeTypes.delivered}Sidi Fournitures`);
  });

  it("records an increase received from a supplier as that supplier's delivery", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/resources/2/`, () =>
        HttpResponse.json({ ...mercury, suppliers: [{ id: 5, name: "Sidi Fournitures" }] }),
      ),
      http.post(`${API}/supplier-deliveries/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/inventory/resources/2?action=increase");

    const dialog = within(await screen.findByRole("dialog", { name: "Augmenter Mercure" }));
    await user.type(dialog.getByLabelText(text.fields.quantity), "2");
    await user.click(dialog.getByLabelText(text.form.fromSupplier));
    await user.selectOptions(dialog.getByLabelText(text.fields.supplier), "5");
    await user.type(dialog.getByLabelText(text.fields.deliveryPrice), "300");
    await user.click(dialog.getByRole("button", { name: text.form.increaseSubmit }));

    await waitFor(() =>
      expect(body).toEqual({
        supplier: 5,
        resource: 2,
        quantity: "2.000",
        price: "300",
        notes: "",
      }),
    );
  });

  it("deletes the resource once confirmed and goes back to its project", async () => {
    let deleted = false;
    server.use(
      http.delete(`${API}/resources/2/`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/inventory/resources/2");

    await user.click(await screen.findByRole("link", { name: new RegExp(text.delete) }));
    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    expect(dialog.getByText(text.remove.question.replace("{name}", "Mercure"))).toBeVisible();
    expect(deleted).toBe(false);
    await user.click(dialog.getByRole("button", { name: messages.common.remove.confirm }));

    await waitFor(() => expect(deleted).toBe(true));
    expect(
      await screen.findByRole("heading", {
        name: messages.common.projectTitle.replace("{name}", "Zouérat 1"),
      }),
    ).toBeVisible();
  });

  it("shows why the backend refuses to delete a resource", async () => {
    server.use(
      http.delete(`${API}/resources/2/`, () =>
        HttpResponse.json(["Une ressource qui a des livraisons ne peut pas être supprimée."], {
          status: 400,
        }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/inventory/resources/2?action=delete");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(dialog.getByRole("button", { name: messages.common.remove.confirm }));

    expect(
      await dialog.findByText("Une ressource qui a des livraisons ne peut pas être supprimée."),
    ).toBeVisible();
  });

  it("offers no delete to a role without the delete right", async () => {
    openAt("/fr/inventory/resources/2?action=delete", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([{ module: "inventory", can_view: true, can_add: true }]),
    });

    expect(await screen.findByRole("heading", { name: "Mercure" })).toBeVisible();
    expect(screen.queryByRole("link", { name: new RegExp(text.delete) })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("answers not found for an unknown resource", async () => {
    server.use(http.get(`${API}/resources/9/`, () => new HttpResponse(null, { status: 404 })));
    openAt("/fr/inventory/resources/9");

    expect(await screen.findByText(/404/)).toBeVisible();
  });
});
