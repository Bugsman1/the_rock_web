import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  API,
  apiRefiningToSettle,
  apiSettlement,
  apiShipment,
  openAt,
  page,
  server,
  serveSettlements,
  text,
} from "./settlementsTesting";

serveSettlements();

function answerShipments(shipments: readonly object[]) {
  const asked: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/shipments/`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return page(shipments);
    }),
  );

  return asked;
}

describe("NewSettlementScreen", () => {
  it("lists the chosen customer's shipments the backend says a settlement can take", async () => {
    const asked = answerShipments([apiShipment(3, "completed")]);
    const router = openAt("/fr/settlements/new");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(text.fields.customer), "Ahm");
    await user.click(await screen.findByRole("option", { name: /Ahmed/ }));

    expect(await screen.findByRole("option", { name: /SHP-00003/ })).toBeInTheDocument();
    expect(router.state.location.search).toBe("?customer=7");
    expect(asked.at(-1)?.get("customer")).toBe("7");
    expect(asked.at(-1)?.get("settleable")).toBe("true");
    expect(screen.getByLabelText(text.fields.shipment)).toHaveValue("3");
  });

  it("saves the settlement and opens its page", async () => {
    answerShipments([apiShipment(3, "completed")]);
    let sent: unknown;
    server.use(
      http.post(`${API}/settlements/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...apiSettlement, id: 9 }, { status: 201 });
      }),
      http.get(`${API}/settlements/9/`, () =>
        HttpResponse.json({ ...apiSettlement, id: 9, number: "STL-2026-00009" }),
      ),
    );
    const router = openAt("/fr/settlements/new?customer=7");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(text.fields.grindingCostPerBag), "250");
    expect(await screen.findByText(text.refinings.empty)).toBeVisible();
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(
      await screen.findByRole("heading", {
        name: text.detail.title.replace("{number}", "STL-2026-00009"),
      }),
    ).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/settlements/9");
    expect(sent).toEqual({
      customer: 7,
      kind: "final",
      shipment: 3,
      grinding_cost_per_bag: "250",
      refining_cost_per_gram: "0",
      debt: "0",
      debt_description: "",
      includes_passengers: true,
      includes_debts: true,
      costs_not_returned: false,
      test_gold_weight: "0.000",
    });
  });

  it("settles in part, leaving the shipment open, when a final settlement leaves refinings unticked", async () => {
    answerShipments([apiShipment(3, "completed")]);
    let sent: unknown;
    server.use(
      http.post(`${API}/settlements/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...apiSettlement, id: 9 }, { status: 201 });
      }),
      http.get(`${API}/settlements/9/`, () => HttpResponse.json({ ...apiSettlement, id: 9 })),
      http.get(`${API}/refining-operations/`, () =>
        page([apiRefiningToSettle(11, "P3-1", "4.000"), apiRefiningToSettle(12, "P3-2", "6.000")]),
      ),
    );
    const router = openAt("/fr/settlements/new?customer=7");
    const user = userEvent.setup();

    await user.click(
      await screen.findByLabelText(text.refinings.choose.replace("{machine}", "Machine 1")),
    );
    expect(screen.getByText(text.refinings.leftOpen)).toBeVisible();
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/settlements/9"));
    expect(sent).toMatchObject({
      kind: "partial",
      shipment: 3,
      includes_passengers: true,
      includes_debts: true,
      refining_operations: [11],
    });
  });

  it("asks which shipment to settle when the customer has several", async () => {
    answerShipments([apiShipment(3, "completed"), apiShipment(5, "completed")]);
    openAt("/fr/settlements/new?customer=7");

    const shipment = await screen.findByLabelText(text.fields.shipment);
    expect(shipment).toHaveValue("");
    expect(screen.getByRole("option", { name: /SHP-00003/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /SHP-00005/ })).toBeInTheDocument();
  });

  it("settles a shipment still in progress partially, with the grinding of its bags", async () => {
    const asked = answerShipments([apiShipment(5, "grinding")]);
    let sent: unknown;
    server.use(
      http.post(`${API}/settlements/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...apiSettlement, id: 9 }, { status: 201 });
      }),
      http.get(`${API}/settlements/9/`, () => HttpResponse.json({ ...apiSettlement, id: 9 })),
      http.get(`${API}/refining-operations/`, () =>
        page([apiRefiningToSettle(11, "P3-1", "0.000")]),
      ),
    );
    const router = openAt("/fr/settlements/new?customer=7");
    const user = userEvent.setup();

    await user.selectOptions(await screen.findByLabelText(text.fields.kind), "partial");
    await waitFor(() => expect(router.state.location.search).toBe("?customer=7&kind=partial"));
    expect(await screen.findByLabelText(text.fields.includesPassengers)).toBeChecked();
    expect(screen.getByRole("option", { name: "SHP-00005" })).toBeInTheDocument();
    expect(asked.at(-1)?.get("partially_settleable")).toBe("true");
    expect(asked.at(-1)?.has("settleable")).toBe(false);

    await user.click(await screen.findByLabelText(text.refinings.chooseAll));

    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "250");
    await user.click(screen.getByLabelText(text.fields.includesPassengers));
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/settlements/9"));
    expect(sent).toMatchObject({
      customer: 7,
      kind: "partial",
      shipment: 5,
      grinding_cost_per_bag: "250",
      includes_passengers: false,
      includes_debts: true,
      refining_operations: [11],
    });
  });

  it("says when the customer has no shipment in progress to settle partially", async () => {
    answerShipments([]);
    openAt("/fr/settlements/new?customer=7&kind=partial");

    expect(await screen.findByText(text.form.noPartialShipments)).toBeVisible();
  });

  it("says when the customer has nothing left to settle", async () => {
    answerShipments([]);
    openAt("/fr/settlements/new?customer=7");

    expect(await screen.findByText(text.form.noShipments)).toBeVisible();
    expect(screen.queryByRole("button", { name: text.form.submit })).not.toBeInTheDocument();
  });

  it("keeps the project it was opened from once the customer is chosen", async () => {
    answerShipments([apiShipment(3, "completed")]);
    const router = openAt("/fr/settlements/new?project=3");
    const user = userEvent.setup();

    expect(await screen.findByRole("link", { name: /Retour/ })).toHaveAttribute(
      "href",
      "/fr/settlements/projects/3",
    );
    await user.type(screen.getByLabelText(text.fields.customer), "Ahm");
    await user.click(await screen.findByRole("option", { name: /Ahmed/ }));

    await waitFor(() => {
      expect(router.state.location.search).toBe("?customer=7&project=3");
    });
  });

  it("shows the customer it was opened for, with no customer search", async () => {
    answerShipments([apiShipment(3, "completed")]);
    openAt("/fr/settlements/new?customer=7&project=3");

    expect(await screen.findByRole("option", { name: /SHP-00003/ })).toBeInTheDocument();
    expect(screen.getByText(text.fields.customer).nextElementSibling).toHaveTextContent("Ahmed");
    expect(screen.queryByRole("combobox", { name: text.fields.customer })).not.toBeInTheDocument();
  });
});
