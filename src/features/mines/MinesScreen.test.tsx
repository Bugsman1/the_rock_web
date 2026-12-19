import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import { common, openAt, serveMines, text, viewOnly } from "./minesTesting";
import type { Sent } from "./minesTesting";

const sent: Sent[] = [];
serveMines(sent);

describe("MinesScreen", () => {
  it("lists the mines with their coordinates and account, and opens one", async () => {
    openAt("/fr/mines");

    const row = (await screen.findByText("Mine de Tasiast")).closest("tr");
    expect(row?.textContent).toContain("20.5675, -15.54");
    expect(row?.textContent).toContain(formatMoney(20000, "fr"));
    expect(row?.textContent).toContain(formatMoney(12000, "fr"));
    expect(row?.textContent).toContain(formatMoney(8000, "fr"));
    expect(screen.getByRole("link", { name: /Mine de Tasiast/ })).toHaveAttribute(
      "href",
      "/fr/mines/3",
    );
  });

  it("finds a mine by its name", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines");

    await screen.findByText("Mine de Tasiast");
    await user.type(screen.getByRole("searchbox"), "akjoujt");

    expect(screen.queryByText("Mine de Tasiast")).toBeNull();
    expect(screen.getByText(text.noResults)).toBeVisible();
  });

  it("adds a mine with its name and GPS coordinates", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines?add=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.name), "Mine d'Akjoujt");
    await user.type(dialog.getByLabelText(text.fields.latitude), "19.7452");
    await user.type(dialog.getByLabelText(text.fields.longitude), "-14.3858");
    const openingBalance = dialog.getByLabelText(text.fields.openingBalance);
    expect(openingBalance).not.toHaveAttribute("inputmode", "decimal");
    await user.clear(openingBalance);
    await user.type(openingBalance, "-2500");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/mines/",
          query: "",
          body: {
            name: "Mine d'Akjoujt",
            latitude: "19.745200",
            longitude: "-14.385800",
            opening_balance: "-2500",
          },
          key: expect.any(String),
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("requires a name and coordinates within their limits", async () => {
    const user = userEvent.setup();
    openAt("/fr/mines?add=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.latitude), "95");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    expect(await dialog.findByText(common.validation.required)).toBeVisible();
    expect(dialog.getByText(text.errors.latitudeInvalid)).toBeVisible();
    expect(dialog.getByText(text.errors.longitudeInvalid)).toBeVisible();
    expect(sent).toEqual([]);
  });

  it("offers no new mine to a role that can only view", async () => {
    openAt("/fr/mines?add=1", viewOnly);

    expect(await screen.findByText("Mine de Tasiast")).toBeVisible();
    expect(screen.queryByRole("link", { name: text.new })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
