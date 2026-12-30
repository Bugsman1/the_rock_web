import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import {
  apiArrival,
  firstPayment,
  openShipment,
  SHIPMENT_API,
  shipmentHandlers,
} from "./shipmentFormTesting";

const API = SHIPMENT_API;
const server = setupServer();
const arrivals = messages.shipments.arrivals;
const form = messages.shipments.form;
const common = messages.common;
const withArrival = {
  total_bags_count: 14,
  remaining_bags: 14,
  transport_total: "5200.00",
  first_transport_total: "3200.00",
  arrivals: [apiArrival()],
};

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function answer(overrides: object = withArrival) {
  server.use(...shipmentHandlers([firstPayment], "0.00", overrides));
}

function arrivalsTable() {
  const section = screen.getByText(arrivals.title, { selector: "h2" }).closest("section");

  if (section === null) {
    throw new Error("no arrivals panel");
  }

  return within(section);
}

function arrivalLabel(number: number) {
  return arrivals.number.replace("{number}", String(number));
}

describe("shipment arrivals", () => {
  it("lists the first arrival with the later ones, each with its own bags and transport", async () => {
    answer();
    openShipment();

    await screen.findByText(arrivals.title, { selector: "h2" });
    const rows = arrivalsTable().getAllByRole("row");

    expect(rows).toHaveLength(3);
    expect(within(rows[1] ?? document.body).getByText("10")).toBeVisible();
    expect(within(rows[2] ?? document.body).getByText("4")).toBeVisible();
    expect(
      within(rows[2] ?? document.body).getByText(messages.shipments.transportMethods.hilux),
    ).toBeVisible();
    expect(
      arrivalsTable().getByRole("button", {
        name: messages.shipments.invoice.openArrival
          .replace("{arrival}", "2")
          .replace("{number}", "SHP-00052"),
      }),
    ).toBeVisible();
  });

  it("shows each arrival's agency and driver's phone with its driver", async () => {
    answer({
      ...withArrival,
      transport_agency: "Sahel Transport",
      arrivals: [apiArrival({ driver_phone: "+22236520714" })],
    });
    openShipment();

    await screen.findByText(arrivals.title, { selector: "h2" });
    const rows = arrivalsTable().getAllByRole("row");

    expect(within(rows[1] ?? document.body).getByText("Sahel Transport")).toBeVisible();
    expect(within(rows[2] ?? document.body).getByText("+222 36 52 07 14")).toBeVisible();
  });

  it("shows no arrivals table while the shipment came in one arrival", async () => {
    answer({});
    openShipment();

    expect(await screen.findByRole("button", { name: arrivals.add })).toBeVisible();
    expect(screen.queryByText(arrivals.title, { selector: "h2" })).not.toBeInTheDocument();
  });

  it("adds an arrival with its own transport and price per bag", async () => {
    answer({});
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-arrivals/`, async ({ request }) => {
        sent = await request.json();
        answer();
        return HttpResponse.json(apiArrival(), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: arrivals.add }));
    const drawer = within(
      screen.getByRole("dialog", { name: arrivals.addTitle.replace("{number}", "SHP-00052") }),
    );
    await user.type(drawer.getByLabelText(form.bagCount), "4");
    await user.selectOptions(
      drawer.getByLabelText(form.transportMethod),
      messages.shipments.transportMethods.hilux,
    );
    await user.type(drawer.getByLabelText(form.bagFare), "500");
    expect(drawer.getByText(form.transportTotal).nextElementSibling).toHaveTextContent("2");
    await user.type(drawer.getByLabelText(form.transportAgency), "Nord Express");
    await user.type(drawer.getByLabelText(form.driverPhone), "12");
    await user.click(drawer.getByRole("button", { name: arrivals.submit }));
    expect(await drawer.findByText(messages.common.validation.phoneInvalid)).toBeVisible();
    await user.clear(drawer.getByLabelText(form.driverPhone));
    await user.type(drawer.getByLabelText(form.driverPhone), "36 52 07 14");
    await user.click(drawer.getByRole("button", { name: arrivals.submit }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent).toMatchObject({
      shipment: 52,
      bags_count: 4,
      transport_method: "hilux",
      vehicle: null,
      bag_transport_cost_per_bag: "500",
      transport_agency: "Nord Express",
      driver_phone: "+22236520714",
    });
    expect(await screen.findByText(arrivals.title, { selector: "h2" })).toBeVisible();
  });

  it("charges an arrival's unloading at the shipment's price until it has its own", async () => {
    answer({ unloading_cost_per_bag: "40.00", unloading_total: "400.00" });
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-arrivals/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: arrivals.add }));
    const drawer = within(screen.getByRole("dialog"));
    const total = () => drawer.getByText(form.unloadingTotal).nextElementSibling;
    await user.type(drawer.getByLabelText(form.bagCount), "4");
    await user.type(drawer.getByLabelText(form.bagFare), "500");
    expect(total()).toHaveTextContent("160");
    await user.type(drawer.getByLabelText(form.unloadingFare), "70");
    expect(total()).toHaveTextContent("280");
    await user.click(drawer.getByRole("button", { name: arrivals.submit }));

    await waitFor(() => expect(sent).toMatchObject({ unloading_cost_per_bag: "70" }));
  });

  it("adds an arrival of passengers only, with no bags", async () => {
    answer({});
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-arrivals/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: arrivals.add }));
    const drawer = within(screen.getByRole("dialog"));
    expect(drawer.getByLabelText(form.bagCount)).not.toBeRequired();
    await user.type(drawer.getByLabelText(form.passengerCount), "2");
    await user.type(drawer.getByLabelText(form.passengerFare), "600");
    await user.click(drawer.getByRole("button", { name: arrivals.submit }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        bags_count: 0,
        bag_transport_cost_per_bag: "0",
        passengers_count: 2,
        passenger_transport_cost_per_person: "600",
      }),
    );
  });

  it("asks the price of the bags once some are typed, and sends nothing", async () => {
    answer({});
    let sent = false;
    server.use(
      http.post(`${API}/shipment-arrivals/`, () => {
        sent = true;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: arrivals.add }));
    const drawer = within(screen.getByRole("dialog"));
    await user.type(drawer.getByLabelText(form.bagCount), "4");
    await user.click(drawer.getByRole("button", { name: arrivals.submit }));

    expect(await drawer.findByText(common.validation.required)).toBeVisible();
    expect(sent).toBe(false);
  });

  it("deletes a later arrival after confirmation, and shows the backend's refusal", async () => {
    answer();
    server.use(
      http.delete(`${API}/shipment-arrivals/7/`, () =>
        HttpResponse.json(["Cet arrivage a des versements."], { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openShipment();

    await user.click(
      await screen.findByRole("button", { name: arrivals.delete.replace("{number}", "2") }),
    );
    const drawer = within(screen.getByRole("dialog", { name: arrivals.deleteTitle }));
    await user.click(drawer.getByRole("button", { name: messages.common.remove.confirm }));

    expect(await drawer.findByText("Cet arrivage a des versements.")).toBeVisible();
  });

  it("takes bags back from the arrival chosen, at most its own bags", async () => {
    answer();
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipment-arrivals/7/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    const takenBack = messages.shipments.takenBackBags;
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: takenBack.button }));
    const dialog = within(screen.getByRole("dialog"));
    await user.selectOptions(dialog.getByLabelText(arrivals.arrival), arrivalLabel(2));
    await user.type(dialog.getByLabelText(takenBack.field), "5");
    await user.click(dialog.getByRole("button", { name: takenBack.submit }));
    expect(await dialog.findByText(takenBack.tooMany.replace("{total}", "4"))).toBeVisible();

    await user.clear(dialog.getByLabelText(takenBack.field));
    await user.type(dialog.getByLabelText(takenBack.field), "2");
    await user.click(dialog.getByRole("button", { name: takenBack.submit }));

    await waitFor(() => expect(sent).toEqual({ taken_back_bags_count: 2 }));
  });

  it("adds a debt to the arrival chosen", async () => {
    answer();
    let sent: unknown;
    server.use(
      http.post(`${API}/shipment-debts/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const debtForm = messages.shipments.debtForm;
    const user = userEvent.setup();
    openShipment();

    await user.click(await screen.findByRole("button", { name: debtForm.add }));
    const drawer = within(screen.getByRole("dialog"));
    await user.selectOptions(drawer.getByLabelText(arrivals.arrival), arrivalLabel(2));
    await user.type(drawer.getByLabelText(debtForm.amount), "150");
    await user.click(drawer.getByRole("button", { name: debtForm.add }));

    await waitFor(() => expect(sent).toMatchObject({ shipment: 52, arrival: 7, amount: "150" }));
  });
});
