import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import {
  firstPayment,
  openShipment,
  SHIPMENT_API,
  shipmentHandlers,
  viewer,
} from "./shipmentFormTesting";

const API = SHIPMENT_API;
const server = setupServer();
const detail = messages.shipments.detail;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function answer(...args: Parameters<typeof shipmentHandlers>) {
  server.use(...shipmentHandlers(...args));
}

function panel(title: string) {
  const section = screen.getByText(title, { selector: "h2" }).closest("section");

  if (section === null) {
    throw new Error(`no panel ${title}`);
  }

  return within(section);
}

describe("ShipmentScreen", () => {
  it("shows no transport payment: the driver is paid from the Caisse", async () => {
    answer([firstPayment]);
    openShipment();

    expect(
      await screen.findByRole("heading", { name: detail.title.replace("{number}", "SHP-00052") }),
    ).toBeVisible();
    expect(screen.queryByText(messages.shipments.statuses.pending)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.shipments.payment.incomplete)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.cash.transport.columns.paid)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.cash.transport.columns.left)).not.toBeInTheDocument();
  });

  it("adds a new debt of its own, with its reason", async () => {
    answer([firstPayment]);
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-debts/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: detail.addDebt }));
    const drawer = within(screen.getByRole("dialog", { name: messages.shipments.debtForm.title }));
    expect(drawer.getByLabelText(messages.shipments.debtForm.notes)).toHaveValue("");
    await user.type(drawer.getByLabelText(messages.shipments.debtForm.amount), "150");
    expect(
      drawer.getByText(messages.shipments.debtForm.after).nextElementSibling,
    ).toHaveTextContent("500");
    await user.type(drawer.getByLabelText(messages.shipments.debtForm.notes), "Carburant");
    await user.click(drawer.getByRole("button", { name: messages.shipments.debtForm.submit }));

    await waitFor(() => {
      expect(sent).toEqual({
        shipment: 52,
        arrival: null,
        amount: "150",
        description: "Carburant",
      });
    });
  });

  it("offers to add a debt to a shipment without one, with no debt field in its form", async () => {
    answer([firstPayment], "0.00");
    openShipment();

    expect(
      await screen.findByRole("button", { name: messages.shipments.debtForm.add }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: detail.addDebt })).toBeNull();
    expect(screen.queryByLabelText(messages.shipments.form.debt)).toBeNull();
    expect(screen.getByText(detail.noDebt)).toBeVisible();
  });

  it("lists every debt with its date, amount and reason, and their total", async () => {
    answer([firstPayment]);
    openShipment();

    await screen.findByText(detail.debtLabel, { selector: "h2" });
    const debt = panel(detail.debtLabel);
    const [header, first, second, total] = debt.getAllByRole("row");

    expect(header).toHaveTextContent(detail.columns.incurredAt);
    expect(header).toHaveTextContent(detail.columns.amount);
    expect(header).toHaveTextContent(messages.shipments.debtForm.notes);
    expect(first).toHaveTextContent(formatMoney(200, "fr"));
    expect(first).toHaveTextContent("Avance sur le prochain voyage");
    expect(second).toHaveTextContent(formatMoney(150, "fr"));
    expect(second).toHaveTextContent("—");
    expect(total).toHaveTextContent(`${messages.common.total}${formatMoney(350, "fr")}`);
    expect(debt.getByRole("button", { name: detail.addDebt })).toBeVisible();
  });

  it("saves the edited shipment without touching its payments, then goes back to the list", async () => {
    answer([firstPayment]);
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    openShipment();

    const bags = await screen.findByLabelText(messages.shipments.form.bagCount);
    expect(bags).toHaveValue(10);
    await user.clear(bags);
    await user.type(bags, "12");
    await user.click(screen.getByRole("button", { name: messages.shipments.form.saveChanges }));

    expect(await screen.findByRole("heading", { name: "project shipments" })).toBeVisible();
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
      messages.toasts.shipmentUpdated,
    );
    expect(sent).toMatchObject({ customer: 7, bags_count: 12, project: 3 });
    expect(sent).not.toHaveProperty("debt");
    expect(sent).not.toHaveProperty("current_payment");
  });

  it("clears the unloading cost when it is emptied", async () => {
    answer([firstPayment], "350.00", {
      unloading_cost_per_bag: "40.00",
      unloading_total: "440.00",
    });
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    openShipment();

    const unloading = await screen.findByLabelText(messages.shipments.form.unloadingFare);
    expect(unloading).toHaveValue(40);
    await user.clear(unloading);
    await user.click(screen.getByRole("button", { name: messages.shipments.form.saveChanges }));

    await screen.findByRole("heading", { name: "project shipments" });
    expect(sent).toMatchObject({ unloading_cost_per_bag: null });
  });

  it("shows the unloading to a role that cannot edit the shipment", async () => {
    answer([firstPayment], "350.00", {
      unloading_cost_per_bag: "40.00",
      unloading_total: "440.00",
    });
    openShipment(viewer);

    const unloadingTotal = await screen.findByText(messages.shipments.form.unloadingTotal);
    expect(unloadingTotal.nextElementSibling).toHaveTextContent(formatMoney(440, "fr"));
    expect(
      screen.getByText(messages.shipments.form.unloadingFare).nextElementSibling,
    ).toHaveTextContent(formatMoney(40, "fr"));
  });

  it("offers one driver's invoice when the passengers travel in another vehicle", async () => {
    answer([firstPayment], "350.00", { passengers_transport_method: "hilux" });
    const parts: (string | null)[] = [];
    server.use(
      http.get(`${API}/shipments/52/invoice/`, ({ request }) => {
        parts.push(new URL(request.url).searchParams.get("part"));
        return new HttpResponse(null, { status: 404 });
      }),
    );
    const user = userEvent.setup();
    openShipment(viewer);

    const vehicle = await screen.findByText(messages.shipments.form.passengersTransportMethod);
    expect(vehicle.nextElementSibling).toHaveTextContent(messages.shipments.transportMethods.hilux);

    const invoice = messages.shipments.invoice;
    await user.click(
      screen.getByRole("button", { name: invoice.open.replace("{number}", "SHP-00052") }),
    );
    const choices = within(
      screen.getByRole("group", { name: invoice.choosePart.replace("{number}", "SHP-00052") }),
    );
    expect(choices.getByRole("button", { name: invoice.parts.all })).toBeVisible();
    expect(choices.getByRole("button", { name: invoice.parts.bags })).toBeVisible();
    await user.click(choices.getByRole("button", { name: invoice.parts.passengers }));
    await user.click(screen.getByRole("button", { name: invoice.fr }));

    await waitFor(() => expect(parts).toEqual(["passengers"]));
  });

  it("opens the invoice of the bags taken back", async () => {
    answer([firstPayment], "350.00", { taken_back_bags_count: 3 });
    const parts: (string | null)[] = [];
    server.use(
      http.get(`${API}/shipments/52/invoice/`, ({ request }) => {
        parts.push(new URL(request.url).searchParams.get("part"));
        return new HttpResponse(null, { status: 404 });
      }),
    );
    const user = userEvent.setup();
    openShipment(viewer);

    const invoice = messages.shipments.invoice;
    await user.click(
      await screen.findByRole("button", { name: invoice.open.replace("{number}", "SHP-00052") }),
    );
    const choices = within(
      screen.getByRole("group", { name: invoice.choosePart.replace("{number}", "SHP-00052") }),
    );
    expect(choices.queryByRole("button", { name: invoice.parts.bags })).toBeNull();
    await user.click(choices.getByRole("button", { name: invoice.parts.taken_back }));
    await user.click(screen.getByRole("button", { name: invoice.fr }));

    await waitFor(() => expect(parts).toEqual(["taken_back"]));
  });

  it("offers the whole invoice only when the passengers travel with the bags", async () => {
    answer([firstPayment]);
    const user = userEvent.setup();
    openShipment(viewer);

    const invoice = messages.shipments.invoice;
    await user.click(
      await screen.findByRole("button", { name: invoice.open.replace("{number}", "SHP-00052") }),
    );

    expect(screen.queryByRole("button", { name: invoice.parts.bags })).toBeNull();
    expect(screen.getByRole("button", { name: invoice.fr })).toBeVisible();
    expect(screen.queryByText(messages.shipments.form.passengersTransportMethod)).toBeNull();
  });

  it("leads back to the history when opened from it", async () => {
    answer([firstPayment]);
    openShipment(undefined, "/fr/shipments/52?from=history");

    expect(await screen.findByRole("link", { name: messages.common.back })).toHaveAttribute(
      "href",
      "/fr/shipments/projects/3/history",
    );
  });

  it("leads back to the shipments of its project by default", async () => {
    answer([firstPayment]);
    openShipment();

    expect(await screen.findByRole("link", { name: messages.common.back })).toHaveAttribute(
      "href",
      "/fr/shipments/projects/3",
    );
  });

  it("shows the shipment without a form to a role that cannot edit it", async () => {
    answer([firstPayment]);
    openShipment(viewer);

    expect(await screen.findByText(detail.detailsTitle)).toBeVisible();
    expect(screen.queryByLabelText(messages.shipments.form.bagCount)).toBeNull();
  });
});
