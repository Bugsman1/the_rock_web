import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { rightsFromApi } from "@/lib/access";
import {
  API,
  cardOf,
  cellsOf,
  decrease,
  openAt,
  page,
  server,
  serveInventory,
  text,
} from "./inventoryTesting";

serveInventory();

const purchase = {
  ...decrease,
  id: 12,
  change_type: "increase",
  refining_operation: null,
  shipment_number: null,
  quantity: "2.000",
  price: "300.00",
};

function servePurchases(purchases: readonly object[]) {
  server.use(http.get(`${API}/resources/2/increases/`, () => page(purchases)));
}

describe("UnpaidPurchases", () => {
  it("lists the purchases not paid yet with a way to pay each one", async () => {
    servePurchases([purchase]);
    openAt("/fr/inventory/resources/2");

    const panel = await waitFor(() => cardOf(text.purchases.title));

    expect(cellsOf(panel.getAllByRole("row")[1])).toEqual([
      "12/10/2026 11:00",
      text.changeTypes.increase,
      "2",
      "300",
      "Aicha",
      text.purchases.pay,
    ]);
    expect(panel.getByRole("link", { name: /Payer l'achat/ })).toHaveAttribute(
      "href",
      "/fr/inventory/resources/2?pay=12",
    );
  });

  it("says when nothing is left to pay", async () => {
    openAt("/fr/inventory/resources/2");

    expect(await screen.findByText(text.purchases.empty)).toBeVisible();
  });

  it("pays a purchase at its price from the cash, once confirmed", async () => {
    let body: unknown;
    servePurchases([purchase]);
    server.use(
      http.post(`${API}/resources/2/increases/12/pay/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/inventory/resources/2?pay=12");

    const dialog = within(await screen.findByRole("dialog"));

    expect(dialog.getByText("300")).toBeVisible();
    expect(body).toBeUndefined();

    await user.click(dialog.getByRole("button", { name: text.purchases.paySubmit }));

    await waitFor(() => expect(body).toEqual({}));
  });

  it("asks the price of a purchase recorded without one", async () => {
    servePurchases([{ ...purchase, price: null }]);
    const user = userEvent.setup();
    openAt("/fr/inventory/resources/2?pay=12");

    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: text.purchases.paySubmit }));

    expect(await dialog.findByText(text.errors.priceAboveZero)).toBeVisible();
  });

  it("shows a view-only role the purchases with no way to pay them", async () => {
    servePurchases([purchase]);
    openAt("/fr/inventory/resources/2?pay=12", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([{ module: "inventory", can_view: true }]),
    });

    const panel = await waitFor(() => cardOf(text.purchases.title));

    expect(panel.queryByRole("link", { name: /Payer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
