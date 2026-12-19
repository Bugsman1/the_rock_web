import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import { SettlementForm } from "./SettlementForm";
import type { NewSettlementValues, SettlementKind } from "./settlements";
import { shipmentRecord, text } from "./settlementsTesting";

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
  includesPassengers: true,
  includesDebts: true,
};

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

    expect(screen.getByRole("option", { name: /SHP-00001/ })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(text.fields.shipment), "2");
    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "250");
    await user.type(screen.getByLabelText(text.fields.refiningCostPerGram), "1500");
    await user.type(screen.getByLabelText(text.fields.debt), "2000");
    await user.type(screen.getByLabelText(text.fields.debtDescription), "Avance");
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        shipmentId: "2",
        grindingCostPerBag: 250,
        refiningCostPerGram: 1500,
        debt: 2000,
        debtDescription: "Avance",
        includesPassengers: true,
        includesDebts: true,
      });
    });
    expect(screen.getByRole("status", { name: text.form.saving })).toBeInTheDocument();
  });

  it("asks the grinding price of the bags a partial settlement settles and lets the user leave out passengers or debts", async () => {
    const user = renderForm({ ...empty, shipmentId: "2" }, "partial");

    expect(screen.getByLabelText(text.fields.grindingCostPerBag)).toBeVisible();
    expect(screen.getByLabelText(text.fields.includesPassengers)).toBeChecked();
    expect(screen.getByLabelText(text.fields.includesDebts)).toBeChecked();

    await user.click(screen.getByLabelText(text.fields.includesDebts));
    await user.type(screen.getByLabelText(text.fields.grindingCostPerBag), "250");
    await user.type(screen.getByLabelText(text.fields.refiningCostPerGram), "1500");
    await user.click(screen.getByRole("button", { name: text.form.submit }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        shipmentId: "2",
        grindingCostPerBag: 250,
        refiningCostPerGram: 1500,
        debt: Number.NaN,
        debtDescription: "",
        includesPassengers: true,
        includesDebts: false,
      });
    });
  });

  it("offers no passenger or debt choice on a final settlement", () => {
    renderForm();

    expect(screen.queryByLabelText(text.fields.includesPassengers)).not.toBeInTheDocument();
    expect(screen.getByLabelText(text.fields.grindingCostPerBag)).toBeVisible();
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

    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText("Déjà réglée : SHP-00001.")).toBeVisible();
    expect(screen.getByRole("button", { name: text.form.submit })).toBeVisible();
  });

  it("says when the save failed for another reason", async () => {
    onSave.mockResolvedValue({ ok: false, fieldErrors: {}, failed: true });
    const user = renderForm({ ...empty, shipmentId: "1" });

    await user.click(screen.getByRole("button", { name: text.form.submit }));

    expect(await screen.findByText(messages.common.saveFailed)).toBeVisible();
  });
});
