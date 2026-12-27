import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import { common, openAt, serveVehicles, text, viewOnly } from "./vehiclesTesting";
import type { Sent } from "./vehiclesTesting";

const sent: Sent[] = [];
serveVehicles(sent);

describe("VehiclesScreen", () => {
  it("lists the vehicles with their account and opens one", async () => {
    openAt("/fr/vehicles");

    const row = (await screen.findByText("Toyota Hilux")).closest("tr");
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain("1234 AB 00");
    expect(row?.textContent).toContain(formatMoney(20000, "fr"));
    expect(row?.textContent).toContain(formatMoney(12000, "fr"));
    expect(row?.textContent).toContain(formatMoney(18000, "fr"));
    expect(screen.getByRole("link", { name: /Toyota Hilux/ })).toHaveAttribute(
      "href",
      "/fr/vehicles/7",
    );
  });

  it("adds a vehicle with its name, plate and opening balance", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles?add=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.name), "Groupe électrogène");
    await user.type(dialog.getByLabelText(text.fields.plate), "GE-01");
    await user.selectOptions(dialog.getByLabelText(text.fields.type), "truck");
    const openingBalance = dialog.getByLabelText(text.fields.openingBalance);
    expect(openingBalance).not.toHaveAttribute("inputmode", "decimal");
    await user.clear(openingBalance);
    await user.type(openingBalance, "-2500");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/vehicles/",
          query: "",
          body: {
            name: "Groupe électrogène",
            plate_number: "GE-01",
            vehicle_type: "truck",
            opening_balance: "-2500",
          },
          key: expect.any(String),
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("adds a vehicle with no opening balance as 0", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles?add=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.name), "Hilux");
    await user.type(dialog.getByLabelText(text.fields.plate), "1234 AB 00");
    await user.selectOptions(dialog.getByLabelText(text.fields.type), "hilux");
    await user.clear(dialog.getByLabelText(text.fields.openingBalance));
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() =>
      expect(sent).toEqual([
        expect.objectContaining({
          body: {
            name: "Hilux",
            plate_number: "1234 AB 00",
            vehicle_type: "hilux",
            opening_balance: "0",
          },
        }),
      ]),
    );
  });

  it("requires a name, a plate and a type", async () => {
    const user = userEvent.setup();
    openAt("/fr/vehicles?add=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    expect(await dialog.findAllByText(common.validation.required)).toHaveLength(3);
    expect(sent).toEqual([]);
  });

  it("offers no new vehicle to a role that can only view", async () => {
    openAt("/fr/vehicles?add=1", viewOnly);

    expect(await screen.findByText("Toyota Hilux")).toBeVisible();
    expect(screen.queryByRole("link", { name: text.new })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
