import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import { formatMoney } from "@/lib/format";
import { API, cellsOf, openAt, page, serveCash, server, text, viewOnly } from "./cashTesting";
import type { Sent } from "./cashTesting";

const sent: Sent[] = [];
serveCash(sent);

const transport = text.transport;
const form = transport.form;
const money = (amount: number) => formatMoney(amount, "fr");
const spaced = (amount: number) => money(amount).replace(/\s/g, " ");

const unpaidShipment: ApiSchema<"Shipment"> = {
  id: 52,
  number: "SHP-00052",
  invoice_number: null,
  invoiced_at: null,
  customer: 4,
  customer_name: "Sidi",
  customer_phone: "+222 46 10 93 25",
  arrival_date: "2026-10-10T08:30:00Z",
  bags_count: 10,
  total_bags_count: 10,
  total_taken_back_bags_count: 0,
  park: "east",
  current_park: "east",
  bag_transport_cost_per_bag: "300.00",
  passengers_count: 1,
  passenger_transport_cost_per_person: "200.00",
  unloading_cost_per_bag: null,
  unloading_total: "0.00",
  current_payment: "1000.00",
  transport_total: "3200.00",
  first_transport_total: "3200.00",
  first_current_payment: "1000.00",
  first_amount_left_to_pay: "2200.00",
  amount_left_to_pay: "2200.00",
  is_fully_paid: false,
  settlement_kind: null,
  debt: "0.00",
  debts: [],
  arrivals: [],
  payments: [
    {
      id: 1,
      amount: "1000.00",
      part: "all",
      arrival: null,
      paid_at: "2026-10-10T08:30:00Z",
      notes: "",
    },
  ],
  transport_method: "truck",
  vehicle_name: "",
  passengers_vehicle_name: "",
  taxes_total: "0.00",
  source: "Chami",
  project: 3,
  status: "pending",
  ground_bags: 0,
  remaining_bags: 10,
  refined_bags: 0,
  is_ground: false,
  is_refined: false,
  is_cancelled: false,
  cancelled_at: null,
  cancelled_by_name: "",
  cancellation_reason: "",
  notes: "",
  created_by_name: "med",
  created_at: "2026-10-10T08:30:00Z",
  updated_at: "2026-10-10T08:30:00Z",
};

function serveUnpaid(shipment: ApiSchema<"Shipment"> = unpaidShipment) {
  const asked: URLSearchParams[] = [];
  let paid = false;
  server.use(
    http.get(`${API}/shipments/`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return page(paid ? [] : [shipment]);
    }),
    http.post(`${API}/shipment-payments/`, async ({ request }) => {
      sent.push({
        method: "POST",
        path: "/shipment-payments/",
        body: await request.json(),
        key: null,
      });
      paid = true;
      return HttpResponse.json({}, { status: 201 });
    }),
  );

  return asked;
}

function transportPanel() {
  const section = screen.getByRole("heading", { name: transport.title }).closest("section");

  if (section === null) {
    throw new Error("no transport panel");
  }

  return within(section);
}

describe("TransportToPay", () => {
  it("lists the project's shipments whose driver is not fully paid, with what is left", async () => {
    const asked = serveUnpaid();
    openAt("/fr/cash/projects/3");

    await screen.findByRole("heading", { name: transport.title });
    const [, row] = transportPanel().getAllByRole("row");
    const cells = cellsOf(row);

    expect(cells.slice(0, 2)).toEqual(["SHP-00052", "Sidi"]);
    expect(cells.slice(3, 6)).toEqual([money(3200), money(1000), money(2200)]);
    expect(asked[0]?.get("project")).toBe("3");
    expect(asked[0]?.get("is_fully_paid")).toBe("false");
  });

  it("pays the driver part of what is left, from the Caisse", async () => {
    serveUnpaid();
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3");

    await screen.findByRole("heading", { name: transport.title });
    await user.click(transportPanel().getByRole("link", { name: /SHP-00052/ }));
    const drawer = within(
      await screen.findByRole("dialog", { name: form.title.replace("{number}", "SHP-00052") }),
    );
    expect(drawer.getByText(form.leftNow).nextElementSibling).toHaveTextContent(spaced(2200));
    expect(drawer.getByText(form.leftAfter).nextElementSibling).toHaveTextContent("—");

    await user.type(drawer.getByLabelText(form.amount), "1200");
    expect(drawer.getByText(form.leftAfter).nextElementSibling).toHaveTextContent(spaced(1000));
    await user.click(drawer.getByRole("button", { name: form.submit }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sent).toEqual([
      expect.objectContaining({
        path: "/shipment-payments/",
        body: expect.objectContaining({ shipment: 52, amount: "1200", part: "all" }),
      }),
    ]);
    expect(await transportPanel().findByText(transport.empty)).toBeVisible();
  });

  it("pays the driver chosen when the passengers travel apart, up to what is left for that driver", async () => {
    serveUnpaid({
      ...unpaidShipment,
      passengers_transport_method: "hilux",
      payments: [
        {
          id: 1,
          amount: "1000.00",
          part: "bags",
          arrival: null,
          paid_at: "2026-10-10T08:30:00Z",
          notes: "",
        },
      ],
    });
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?payTransport=52");

    const drawer = within(
      await screen.findByRole("dialog", { name: form.title.replace("{number}", "SHP-00052") }),
    );
    expect(drawer.getByText(form.leftNow).nextElementSibling).toHaveTextContent(spaced(2000));

    await user.selectOptions(drawer.getByLabelText(form.driver), form.drivers.passengers);
    expect(drawer.getByText(form.leftNow).nextElementSibling).toHaveTextContent(spaced(200));
    await user.type(drawer.getByLabelText(form.amount), "300");
    expect(
      await drawer.findByText(form.errors.amountTooHigh.replace("{left}", spaced(200))),
    ).toBeVisible();

    await user.clear(drawer.getByLabelText(form.amount));
    await user.type(drawer.getByLabelText(form.amount), "200");
    await user.click(drawer.getByRole("button", { name: form.submit }));

    await waitFor(() => {
      expect(sent).toEqual([
        expect.objectContaining({
          body: expect.objectContaining({ amount: "200", part: "passengers" }),
        }),
      ]);
    });
  });

  it("pays the driver of the arrival chosen, up to what is left for that arrival", async () => {
    serveUnpaid({
      ...unpaidShipment,
      arrivals: [
        {
          id: 7,
          shipment: 52,
          shipment_number: "SHP-00052",
          arrival_date: "2026-10-12T09:00:00Z",
          bags_count: 4,
          bag_transport_cost_per_bag: "500.00",
          transport_method: "hilux",
          vehicle_name: "",
          taxes_total: "0.00",
          unloading_total: "0.00",
          transport_total: "2000.00",
          current_payment: "0.00",
          amount_left_to_pay: "2000.00",
          taken_back_refund: "0.00",
          invoice_number: "INV-52-2",
          invoiced_at: null,
          created_by_name: "med",
          created_at: "2026-10-12T09:00:00Z",
          updated_at: "2026-10-12T09:00:00Z",
        },
      ],
    });
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?payTransport=52");

    const drawer = within(
      await screen.findByRole("dialog", { name: form.title.replace("{number}", "SHP-00052") }),
    );
    expect(drawer.getByText(form.leftNow).nextElementSibling).toHaveTextContent(spaced(2200));

    await user.selectOptions(
      drawer.getByLabelText(form.arrival),
      form.arrivalOption.replace("{number}", "2"),
    );
    expect(drawer.getByText(form.leftNow).nextElementSibling).toHaveTextContent(spaced(2000));
    await user.type(drawer.getByLabelText(form.amount), "2000");
    await user.click(drawer.getByRole("button", { name: form.submit }));

    await waitFor(() => {
      expect(sent).toEqual([
        expect.objectContaining({
          body: expect.objectContaining({ amount: "2000", part: "all", arrival: 7 }),
        }),
      ]);
    });
  });

  it("asks for no driver when the passengers came with the bags", async () => {
    serveUnpaid();
    openAt("/fr/cash/projects/3?payTransport=52");

    const drawer = within(
      await screen.findByRole("dialog", { name: form.title.replace("{number}", "SHP-00052") }),
    );
    expect(drawer.queryByLabelText(form.driver)).toBeNull();
    expect(drawer.queryByLabelText(form.arrival)).toBeNull();
  });

  it("refuses a payment above what is left as soon as it is typed", async () => {
    serveUnpaid();
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?payTransport=52");

    const drawer = within(
      await screen.findByRole("dialog", { name: form.title.replace("{number}", "SHP-00052") }),
    );
    await user.type(drawer.getByLabelText(form.amount), "2500");

    expect(
      await drawer.findByText(form.errors.amountTooHigh.replace("{left}", spaced(2200))),
    ).toBeVisible();
    expect(sent).toEqual([]);
  });

  it("shows the list without a way to pay to a role that cannot add to the Caisse", async () => {
    serveUnpaid();
    openAt("/fr/cash/projects/3?payTransport=52", viewOnly);

    await screen.findByRole("heading", { name: transport.title });
    expect(transportPanel().getByText("SHP-00052")).toBeVisible();
    expect(transportPanel().queryByRole("link", { name: /SHP-00052/ })).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the page when the shipments cannot be read, and says so in the panel", async () => {
    server.use(http.get(`${API}/shipments/`, () => new HttpResponse(null, { status: 403 })));
    openAt("/fr/cash/projects/3");

    await screen.findByRole("heading", { name: transport.title });
    expect(transportPanel().getByRole("alert")).toBeVisible();
    expect(screen.getByRole("heading", { name: text.list.title })).toBeVisible();
  });
});
