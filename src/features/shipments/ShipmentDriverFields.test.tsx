import { screen, waitFor } from "@testing-library/react";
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

const server = setupServer();
const form = messages.shipments.form;
const spaced = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");
const camion = `Camion Volvo · 1234 AB 00`;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function answer(...args: Parameters<typeof shipmentHandlers>) {
  server.use(...shipmentHandlers(...args));
}

function readOnlyValue(label: string) {
  return screen.getByText(label, { selector: "span" }).nextElementSibling?.textContent;
}

describe("shipment drivers", () => {
  it("offers an outside driver or the mill's vehicles, and asks the tax per bag for the mill's", async () => {
    answer([]);
    const user = userEvent.setup();
    openShipment();

    const driver = await screen.findByLabelText(form.driver);
    expect(driver).toHaveDisplayValue(form.outsideDriver);
    expect(screen.queryByLabelText(form.taxPerBag)).toBeNull();

    await user.selectOptions(driver, camion);
    await user.type(screen.getByLabelText(form.taxPerBag), "50");

    expect(readOnlyValue(form.taxesTotal)).toBe(formatMoney(500, "fr"));
    expect(readOnlyValue(form.transportTotal)).toBe(formatMoney(3200, "fr"));
    expect(readOnlyValue(form.customerTotal)).toBe(formatMoney(3700, "fr"));
  });

  it("refuses a tax per bag above the fare per bag", async () => {
    answer([]);
    const user = userEvent.setup();
    openShipment();

    await user.selectOptions(await screen.findByLabelText(form.driver), camion);
    await user.type(screen.getByLabelText(form.taxPerBag), "301");
    await user.tab();

    expect(await screen.findByText(form.errors.taxAboveFare)).toBeVisible();
  });

  it("asks the passengers' driver only when they travel apart, and sends both", async () => {
    answer([]);
    let sent: unknown;
    server.use(
      http.patch(`${SHIPMENT_API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    openShipment();

    await screen.findByLabelText(form.driver);
    expect(screen.queryByLabelText(form.passengersDriver)).toBeNull();
    await user.selectOptions(
      screen.getByLabelText(form.passengersTransportMethod),
      messages.shipments.transportMethods.hilux,
    );
    await user.selectOptions(screen.getByLabelText(form.passengersDriver), "Hilux · 5678 CD 00");
    await user.click(screen.getByRole("button", { name: form.saveChanges }));

    await waitFor(() => {
      expect(sent).toMatchObject({
        vehicle: null,
        passengers_transport_method: "hilux",
        passengers_vehicle: 5,
        tax_per_bag: "0",
      });
    });
  });

  it("keeps the drivers once the shipment has payments", async () => {
    answer([firstPayment], "0.00", {
      vehicle: 4,
      vehicle_name: "Camion Volvo",
      tax_per_bag: "50.00",
    });
    openShipment();

    expect(await screen.findByLabelText(form.taxPerBag)).toHaveValue(50);
    expect(screen.queryByLabelText(form.driver)).toBeNull();
    expect(readOnlyValue(form.driver)).toBe(camion);
    expect(readOnlyValue(form.passengersTransportMethod)).toBe(form.sameVehicle);
  });

  it("shows the driver and the taxes to a role that cannot edit", async () => {
    answer([], "0.00", {
      vehicle: 4,
      vehicle_name: "Camion Volvo",
      tax_per_bag: "50.00",
      taxes_total: "500.00",
    });
    openShipment(viewer);

    expect(await screen.findByText("Camion Volvo")).toBeVisible();
    expect(screen.getByText(form.taxPerBag).nextElementSibling).toHaveTextContent(spaced(50));
    expect(screen.getByText(form.taxesTotal).nextElementSibling).toHaveTextContent(spaced(500));
  });
});
