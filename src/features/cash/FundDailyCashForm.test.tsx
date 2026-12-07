import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { common, openAt, serveCash, text, viewOnly } from "./cashTesting";
import type { Sent } from "./cashTesting";

const sent: Sent[] = [];
serveCash(sent);

describe("FundDailyCashForm", () => {
  it("hands money from the project's cash to its daily cash", async () => {
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3");

    await user.click(await screen.findByRole("link", { name: text.fundDaily }));
    const dialog = within(await screen.findByRole("dialog", { name: text.fund.title }));
    await user.type(dialog.getByLabelText(text.fields.amount), "20000");
    await user.type(dialog.getByLabelText(text.fund.notes), "Semaine 49");
    await user.click(dialog.getByRole("button", { name: text.fund.submit }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/daily-cash-fundings/",
          body: { project: 3, amount: "20000", funded_at: expect.any(String), notes: "Semaine 49" },
          key: expect.any(String),
        },
      ]),
    );
  });

  it("requires an amount", async () => {
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?fund=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.fund.title }));
    await user.click(dialog.getByRole("button", { name: text.fund.submit }));

    expect(await dialog.findByText(text.form.amountInvalid)).toBeVisible();
    expect(dialog.queryByText(common.validation.required)).toBeNull();
    expect(sent).toEqual([]);
  });

  it("is not offered to a role that cannot add to the cash", async () => {
    openAt("/fr/cash/projects/3?fund=1", viewOnly);

    expect(await screen.findByRole("heading", { name: text.list.title })).toBeVisible();
    expect(screen.queryByRole("link", { name: text.fundDaily })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
