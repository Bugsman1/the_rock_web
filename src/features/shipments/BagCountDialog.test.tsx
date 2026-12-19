import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import { firstPayment, openShipment, SHIPMENT_API, shipmentHandlers } from "./shipmentFormTesting";

const API = SHIPMENT_API;
const server = setupServer();
const detail = messages.shipments.detail;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function answer(...args: Parameters<typeof shipmentHandlers>) {
  server.use(...shipmentHandlers(...args));
}

function fact(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
}

async function openDialog(button: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: button }));
  return { user, dialog: within(screen.getByRole("dialog")) };
}

describe("test bags", () => {
  const testBags = messages.shipments.testBags;
  const openTestBags = () => openDialog(testBags.button);

  it("shows the bags to grind, the test bags and the bags carried", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, test_bags_count: 1.5 });
    openShipment();

    expect(await screen.findByText(detail.currentBags)).toBeVisible();
    expect([fact(detail.currentBags), fact(detail.testBags), fact(detail.totalBags)]).toEqual([
      "8,5",
      "1,5",
      "10",
    ]);
  });

  it("is not offered while the bags have not arrived", async () => {
    answer([], "0.00", { bags_count: 0, bag_transport_cost_per_bag: "0.00", remaining_bags: 0 });
    openShipment();

    expect(
      await screen.findByRole("button", { name: messages.shipments.cancel.button }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: testBags.button })).toBeNull();
  });

  it("sends the test bags only, keeping the bags carried", async () => {
    answer([firstPayment]);
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        answer([firstPayment], "350.00", { bags_count: 10, test_bags_count: 1.5 });
        return HttpResponse.json({});
      }),
    );
    openShipment();
    const { user, dialog } = await openTestBags();

    await user.type(dialog.getByLabelText(testBags.field), "1.5");
    expect(dialog.getByText("8,5")).toBeVisible();
    await user.click(dialog.getByRole("button", { name: testBags.submit }));

    await waitFor(() => expect(fact(detail.testBags)).toBe("1,5"));
    expect(sent).toEqual({ test_bags_count: 1.5 });
    expect(fact(detail.currentBags)).toBe("8,5");
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
      messages.toasts.testBagsSaved,
    );
  });

  it("keeps the full bag count in the form after the test bags, so they are never charged twice", async () => {
    answer([firstPayment]);
    server.use(
      http.patch(`${API}/shipments/52/`, () => {
        answer([firstPayment], "350.00", { bags_count: 10, test_bags_count: 1.5 });
        return HttpResponse.json({});
      }),
    );
    openShipment();
    const form = messages.shipments.form;
    const transportTotal = () =>
      within(
        screen.getByRole("button", { name: form.saveChanges }).closest("form") ?? document.body,
      )
        .getByText(form.transportTotal)
        .nextElementSibling?.textContent?.replace(/\s/g, " ");

    expect(await screen.findByLabelText(form.bagCount)).toHaveValue(10);
    expect(transportTotal()).toBe("3 200");

    const { user, dialog } = await openTestBags();
    await user.type(dialog.getByLabelText(testBags.field), "1.5");
    await user.click(dialog.getByRole("button", { name: testBags.submit }));

    await waitFor(() => expect(fact(detail.testBags)).toBe("1,5"));
    expect(screen.getByLabelText(form.bagCount)).toHaveValue(10);
    expect(transportTotal()).toBe("3 200");
  });

  it("edits the bags carried, test bags included, and sends them as typed", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, test_bags_count: 1.5 });
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    openShipment();
    const form = messages.shipments.form;

    const bags = await screen.findByLabelText(form.bagCount);
    expect(bags).toHaveValue(10);
    await user.clear(bags);
    await user.type(bags, "12");
    await user.click(screen.getByRole("button", { name: form.saveChanges }));

    await screen.findByRole("heading", { name: "project shipments" });
    expect(sent).toMatchObject({ bags_count: 12 });
    expect(sent).not.toHaveProperty("test_bags_count");
  });

  it("clears the test bags with 0", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, test_bags_count: 1.5 });
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    openShipment();
    const { user, dialog } = await openTestBags();

    const field = dialog.getByLabelText(testBags.field);
    expect(field).toHaveValue(1.5);
    await user.clear(field);
    await user.type(field, "0");
    await user.click(dialog.getByRole("button", { name: testBags.submit }));

    await waitFor(() => expect(sent).toEqual({ test_bags_count: 0 }));
  });

  it("refuses as many test bags as the shipment has, and sends nothing", async () => {
    answer([firstPayment]);
    let sent = false;
    server.use(
      http.patch(`${API}/shipments/52/`, () => {
        sent = true;
        return HttpResponse.json({});
      }),
    );
    openShipment();
    const { user, dialog } = await openTestBags();

    await user.type(dialog.getByLabelText(testBags.field), "10");
    await user.click(dialog.getByRole("button", { name: testBags.submit }));

    expect(await dialog.findByText(testBags.tooMany.replace("{total}", "10"))).toBeVisible();
    expect(sent).toBe(false);
  });

  it("shows the backend's refusal on the test bags", async () => {
    answer([firstPayment]);
    server.use(
      http.patch(`${API}/shipments/52/`, () =>
        HttpResponse.json(
          { bags_count: ["4 sacs de cette expédition sont déjà en broyage."] },
          { status: 400 },
        ),
      ),
    );
    openShipment();
    const { user, dialog } = await openTestBags();

    await user.type(dialog.getByLabelText(testBags.field), "7");
    await user.click(dialog.getByRole("button", { name: testBags.submit }));

    expect(
      await dialog.findByText("4 sacs de cette expédition sont déjà en broyage."),
    ).toBeVisible();
  });
});

describe("bags taken back", () => {
  const takenBack = messages.shipments.takenBackBags;
  const openTakenBack = () => openDialog(takenBack.button);

  it("sends the bags taken back only, then shows them apart from the bags to grind", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, remaining_bags: 6 });
    let sent: unknown;
    server.use(
      http.patch(`${API}/shipments/52/`, async ({ request }) => {
        sent = await request.json();
        answer([firstPayment], "350.00", {
          bags_count: 10,
          taken_back_bags_count: 4,
          remaining_bags: 2,
        });
        return HttpResponse.json({});
      }),
    );
    openShipment();
    expect(await screen.findByText(detail.currentBags)).toBeVisible();
    expect(screen.queryByText(detail.takenBackBags, { selector: "dt" })).toBeNull();
    const { user, dialog } = await openTakenBack();

    await user.type(dialog.getByLabelText(takenBack.field), "4");
    expect(dialog.getByText("6")).toBeVisible();
    await user.click(dialog.getByRole("button", { name: takenBack.submit }));

    await waitFor(() => expect(fact(detail.takenBackBags)).toBe("4"));
    expect(sent).toEqual({ taken_back_bags_count: 4 });
    expect([fact(detail.currentBags), fact(detail.totalBags)]).toEqual(["6", "10"]);
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
      messages.toasts.takenBackBagsSaved,
    );
  });

  it("refuses more bags than those not given to grinding, and sends nothing", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, remaining_bags: 6 });
    let sent = false;
    server.use(
      http.patch(`${API}/shipments/52/`, () => {
        sent = true;
        return HttpResponse.json({});
      }),
    );
    openShipment();
    const { user, dialog } = await openTakenBack();

    await user.type(dialog.getByLabelText(takenBack.field), "6.5");
    await user.click(dialog.getByRole("button", { name: takenBack.submit }));

    expect(await dialog.findByText(takenBack.tooMany.replace("{total}", "6"))).toBeVisible();
    expect(sent).toBe(false);
  });

  it("shows the backend's refusal on the bags taken back", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, remaining_bags: 6 });
    server.use(
      http.patch(`${API}/shipments/52/`, () =>
        HttpResponse.json({ taken_back_bags_count: ["Trop de sacs."] }, { status: 400 }),
      ),
    );
    openShipment();
    const { user, dialog } = await openTakenBack();

    await user.type(dialog.getByLabelText(takenBack.field), "2");
    await user.click(dialog.getByRole("button", { name: takenBack.submit }));

    expect(await dialog.findByText("Trop de sacs.")).toBeVisible();
  });

  it("is not offered once every bag has gone to grinding", async () => {
    answer([firstPayment], "350.00", { bags_count: 10, remaining_bags: 0 });
    openShipment();

    expect(
      await screen.findByRole("button", { name: messages.shipments.testBags.button }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: takenBack.button })).toBeNull();
  });
});
