import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import { SettlementForm } from "./SettlementForm";
import type { NewSettlementValues, SettlementKind } from "./settlements";
import {
  API,
  apiRefiningToSettle,
  page,
  server,
  serveSettlements,
  shipmentRecord,
  text,
} from "./settlementsTesting";

serveSettlements();

const onSave = vi.fn();

beforeEach(() => {
  onSave.mockReset();
  onSave.mockResolvedValue({ ok: true });
});

const empty: NewSettlementValues = {
  shipmentId: "",
  grindingCostPerBag: Number.NaN,
  refiningCostPerGram: Number.NaN,
  debt: Number.NaN,
  debtDescription: "",
  testGoldWeight: Number.NaN,
  includesPassengers: true,
  includesDebts: true,
  costsNotReturned: false,
  refiningIds: [],
};

function serveRefinings() {
  const asked: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/refining-operations/`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return page([
        apiRefiningToSettle(11, "P3-1", "0.000"),
        apiRefiningToSettle(12, "P3-2", "0.450"),
      ]);
    }),
  );
  return asked;
}

function renderForm(defaultValues: NewSettlementValues = empty, kind: SettlementKind = "final") {
  render(
    <RouterProvider
      router={createMemoryRouter([
        {
          path: "*",
          element: (
            <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
              <SettlementForm
                kind={kind}
                defaultValues={defaultValues}
                shipments={[
                  shipmentRecord({ id: "1", shipmentNumber: "SHP-00001" }),
                  shipmentRecord({
                    id: "2",
                    shipmentNumber: "SHP-00002",
                    status: "grinding",
                    stage: "grinding",
                  }),
                  shipmentRecord({ id: "3", shipmentNumber: "SHP-00003", testBags: 2 }),
                ]}
                submitLabel={text.form.submit}
                savedMessage={messages.toasts.settlementAdded}
                onSave={onSave}
                onCancel={vi.fn()}
              />
            </IntlProvider>
          ),
        },
      ])}
    />,
  );

  return userEvent.setup();
}

describe("SettlementForm", () => {
  it("settles the chosen shipment with what the user entered", async () => {
    const user = renderForm();

    expect(screen.getByRole("option", { name: "SHP-00001" })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(text.fields.shipment), "2");
    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "250");
    await user.type(screen.getByLabelText(text.fields.refiningCostPerGram), "1500");
    await user.type(screen.getByLabelText(text.fields.debt), "2000");
    await user.type(screen.getByLabelText(text.fields.debtDescription), "Avance");
    await user.click(screen.getByLabelText(text.fields.costsNotReturned));

    expect(await screen.findByText(text.refinings.empty)).toBeVisible();
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        {
          shipmentId: "2",
          grindingCostPerBag: 250,
          refiningCostPerGram: 1500,
          debt: 2000,
          debtDescription: "Avance",
          testGoldWeight: Number.NaN,
          includesPassengers: true,
          includesDebts: true,
          costsNotReturned: true,
          refiningIds: [],
        },
        "final",
      );
    });
    expect(screen.getByRole("status", { name: text.form.saving })).toBeInTheDocument();
    expect(screen.getByText(text.refinings.empty)).toBeVisible();
  });

  it("settles only the refinings the user ticks, one at 0 g included", async () => {
    const asked = serveRefinings();
    const user = renderForm({ ...empty, shipmentId: "2" }, "partial");

    const refinings = within(await screen.findByRole("table"));
    expect(
      within(refinings.getByRole("row", { name: /Machine 1/ })).getByRole("cell", { name: "0" }),
    ).toBeVisible();
    expect(asked[0]?.get("shipment")).toBe("2");
    expect(asked[0]?.get("gold_weighed")).toBe("true");
    expect(asked[0]?.get("settled")).toBe("false");

    await user.click(
      refinings.getByLabelText(text.refinings.choose.replace("{machine}", "Machine 1")),
    );
    expect(
      screen.getByText(text.refinings.chosen.replace("{bags}", "2").replace("{gold}", "0")),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ refiningIds: ["11"] }),
        "partial",
      );
    });
  });

  it("needs a refining ticked, and can tick them all", async () => {
    serveRefinings();
    const user = renderForm({ ...empty, shipmentId: "2" }, "partial");

    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    expect(await screen.findByText(text.errors.refiningsRequired)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText(text.refinings.chooseAll));
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ refiningIds: ["11", "12"] }),
        "partial",
      );
    });
  });

  it("needs a refining ticked on a final settlement, and makes a partial one when some are left", async () => {
    serveRefinings();
    const user = renderForm({ ...empty, shipmentId: "1" });

    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    expect(await screen.findByText(text.errors.refiningsRequired)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();

    await user.click(
      screen.getByLabelText(text.refinings.choose.replace("{machine}", "Machine 2")),
    );
    expect(screen.getByText(text.refinings.leftOpen)).toBeVisible();
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ refiningIds: ["12"], includesPassengers: true }),
        "partial",
      );
    });
  });

  it("makes the final settlement when every refining is ticked", async () => {
    serveRefinings();
    const user = renderForm({ ...empty, shipmentId: "1" });

    await user.click(await screen.findByLabelText(text.refinings.chooseAll));
    expect(screen.queryByText(text.refinings.leftOpen)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ refiningIds: ["11", "12"] }),
        "final",
      );
    });
  });

  it("asks the grinding price of the bags a partial settlement settles and lets the user leave out passengers or debts", async () => {
    serveRefinings();
    const user = renderForm({ ...empty, shipmentId: "2" }, "partial");

    await user.click(await screen.findByLabelText(text.refinings.chooseAll));
    expect(screen.getByLabelText(text.fields.grindingCostPerBag)).toBeVisible();
    expect(screen.getByLabelText(text.fields.includesPassengers)).toBeChecked();
    expect(screen.getByLabelText(text.fields.includesDebts)).toBeChecked();
    expect(screen.queryByLabelText(text.fields.costsNotReturned)).not.toBeInTheDocument();

    await user.click(screen.getByLabelText(text.fields.includesDebts));
    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "250");
    await user.type(screen.getByLabelText(text.fields.refiningCostPerGram), "1500");
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        {
          shipmentId: "2",
          grindingCostPerBag: 250,
          refiningCostPerGram: 1500,
          debt: Number.NaN,
          debtDescription: "",
          testGoldWeight: Number.NaN,
          includesPassengers: true,
          includesDebts: false,
          costsNotReturned: false,
          refiningIds: ["11", "12"],
        },
        "partial",
      );
    });
  });

  it("offers no passenger or debt choice on a final settlement, only costs not returned", () => {
    renderForm();

    expect(screen.queryByLabelText(text.fields.includesPassengers)).not.toBeInTheDocument();
    expect(screen.getByLabelText(text.fields.costsNotReturned)).not.toBeChecked();
    expect(screen.getByLabelText(text.fields.grindingCostPerBag)).toBeVisible();
  });

  it("asks the gold of the test bags only on a final settlement of a shipment that has some", async () => {
    const user = renderForm();
    const goldLabel = text.fields.testGoldWeight;

    expect(screen.queryByLabelText(goldLabel)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(text.fields.shipment), "1");
    expect(screen.queryByLabelText(goldLabel)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(text.fields.shipment), "3");
    await user.type(screen.getByLabelText(goldLabel), "-1");
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    expect(await screen.findByText(text.errors.amountInvalid)).toBeVisible();

    await user.clear(screen.getByLabelText(goldLabel));
    await user.type(screen.getByLabelText(goldLabel), "2.5");
    await screen.findByText(text.refinings.empty);
    await user.click(screen.getByRole("button", { name: text.form.submit }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ shipmentId: "3", testGoldWeight: 2.5 }),
        "final",
      );
    });
  });

  it("does not ask the gold of the test bags on a partial settlement", () => {
    renderForm({ ...empty, shipmentId: "3" }, "partial");

    expect(screen.queryByLabelText(text.fields.testGoldWeight)).not.toBeInTheDocument();
  });

  it("needs a shipment", async () => {
    const user = renderForm();

    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText(text.errors.shipmentRequired)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses a negative amount", async () => {
    const user = renderForm({ ...empty, shipmentId: "1" });

    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "-5");
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText(text.errors.amountInvalid)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows why the backend refused the settlement", async () => {
    onSave.mockResolvedValue({
      ok: false,
      fieldErrors: { shipmentId: "Déjà réglée : SHP-00001." },
      failed: false,
    });
    const user = renderForm({ ...empty, shipmentId: "1" });

    await screen.findByText(text.refinings.empty);
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText("Déjà réglée : SHP-00001.")).toBeVisible();
    expect(screen.getByRole("button", { name: text.form.submit })).toBeVisible();
  });

  it("says when the save failed for another reason", async () => {
    onSave.mockResolvedValue({ ok: false, fieldErrors: {}, failed: true });
    const user = renderForm({ ...empty, shipmentId: "1" });

    await screen.findByText(text.refinings.empty);
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText(messages.common.saveFailed)).toBeVisible();
  });
});
