import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import { openAt, serveCash, text } from "./cashTesting";
import type { Sent } from "./cashTesting";

const sent: Sent[] = [];
serveCash(sent);

describe("NewCategoryField", () => {
  it("adds a category of the movement's type and picks it", async () => {
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?new=expense");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.expenseTitle }));
    await user.click(dialog.getByRole("button", { name: text.categories.addCategory }));
    await user.type(dialog.getByLabelText(text.categories.fields.name), "Loyer");
    await user.click(dialog.getByRole("button", { name: text.categories.add }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/cash-categories/",
          body: { name: "Loyer", transaction_type: "expense" },
          key: expect.any(String),
        },
      ]),
    );
    await waitFor(() => expect(dialog.getByLabelText(text.fields.category)).toHaveValue("6"));
    expect(dialog.getByRole("option", { name: "Loyer" })).toBeInTheDocument();
  });

  it("asks a name before adding", async () => {
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?new=expense");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.expenseTitle }));
    await user.click(dialog.getByRole("button", { name: text.categories.addCategory }));
    await user.click(dialog.getByRole("button", { name: text.categories.add }));

    expect(await dialog.findByText(/obligatoire/)).toBeVisible();
    expect(sent).toEqual([]);
  });

  it("offers no new category to a role that edits movements but cannot add", async () => {
    openAt("/fr/cash/projects/3?edit=9", {
      ...noAccess,
      rights: rightsFromApi([{ module: "cash", can_view: true, can_edit: true }]),
    });

    const dialog = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    expect(dialog.getByLabelText(text.fields.category)).toBeVisible();
    expect(dialog.queryByRole("button", { name: text.categories.addCategory })).toBeNull();
  });
});
