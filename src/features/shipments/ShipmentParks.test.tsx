import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import { formatMoney } from "@/lib/format";
import {
  apiArrival,
  firstPayment,
  openShipment,
  SHIPMENT_API,
  shipmentHandlers,
} from "./shipmentFormTesting";

const API = SHIPMENT_API;
const server = setupServer();
const text = messages.shipments.parkTransfers;
const form = messages.shipments.form;
const button = (park: string) => text.button.replace("{park}", park);

const transfer = {
  id: 3,
  shipment: 52,
  shipment_number: "SHP-00052",
  from_park: "west",
  to_park: "east",
  bags_count: 10,
  cost: "5000.00",
  transferred_at: "2026-10-11T08:30:00Z",
  notes: "",
  created_by_name: "med",
  created_at: "2026-10-11T08:30:00Z",
};

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function answer(transfers: readonly object[] = [], shipment: object = {}) {
  const stamps = { created_at: "2026-10-10T08:30:00Z", updated_at: "2026-10-10T08:30:00Z" };

  server.use(
    http.get(`${API}/projects/`, () =>
      HttpResponse.json({
        count: 1,
        results: [
          { id: 3, name: "Zouérat 1", status: "active", has_unloading_parks: true, ...stamps },
        ],
      }),
    ),
    http.get(`${API}/park-transfers/`, () =>
      HttpResponse.json({ count: transfers.length, results: transfers }),
    ),
    ...shipmentHandlers([firstPayment], "0.00", {
      park: "west",
      current_park: "west",
      total_bags_count: 10,
      remaining_bags: 10,
      ...shipment,
    }),
  );
}

describe("park transfers", () => {
  it("shows the cost before moving the whole shipment to the other park", async () => {
    answer();
    let sent: unknown;
    server.use(
      http.post(`${API}/park-transfers/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(transfer, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: button(messages.parks.east) }));
    const drawer = within(screen.getByRole("dialog", { name: text.title }));
    expect(drawer.getByText(text.cost).nextElementSibling).toHaveTextContent(
      formatMoney(5000, "fr").replace(/\s/g, " "),
    );
    expect(sent).toBeUndefined();

    await user.click(drawer.getByRole("button", { name: text.confirm }));

    await waitFor(() => expect(sent).toEqual({ shipment: 52, to_park: "east", notes: "" }));
  });

  it("shows the backend's refusal when the daily cash cannot pay", async () => {
    answer();
    server.use(
      http.post(`${API}/park-transfers/`, () =>
        HttpResponse.json(["Caisse quotidienne insuffisante."], { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: button(messages.parks.east) }));
    const drawer = within(screen.getByRole("dialog", { name: text.title }));
    await user.click(drawer.getByRole("button", { name: text.confirm }));

    expect(await drawer.findByRole("alert")).toHaveTextContent("Caisse quotidienne insuffisante.");
  });

  it("locks the park and the project of a transferred shipment", async () => {
    answer([transfer], { current_park: "east" });
    openShipment();

    expect(await screen.findByText(text.historyTitle, { selector: "h2" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: new RegExp(form.park) })).toBeNull();
    expect(screen.queryByRole("combobox", { name: new RegExp(form.mill) })).toBeNull();
  });

  it("says why a transfer cannot be deleted", async () => {
    answer([transfer], { current_park: "east" });
    server.use(
      http.delete(`${API}/park-transfers/3/`, () =>
        HttpResponse.json({ shipment: ["Seul le dernier transfert."] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: text.delete }));
    const drawer = within(screen.getByRole("dialog", { name: text.deleteTitle }));
    await user.click(drawer.getByRole("button", { name: messages.common.remove.confirm }));

    expect(await drawer.findByRole("alert")).toHaveTextContent("Seul le dernier transfert.");
  });

  it("puts a later arrival in the shipment's current park unless changed", async () => {
    answer([], { current_park: "east" });
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-arrivals/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(apiArrival(), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: messages.shipments.arrivals.add }));
    const drawer = within(screen.getByRole("dialog"));
    expect(drawer.getByLabelText(form.park)).toHaveValue("east");
    await user.type(drawer.getByLabelText(form.bagCount), "4");
    await user.type(drawer.getByLabelText(form.bagFare), "500");
    await user.click(drawer.getByRole("button", { name: messages.shipments.arrivals.submit }));

    await waitFor(() => expect(sent).toMatchObject({ shipment: 52, park: "east" }));
  });
});
