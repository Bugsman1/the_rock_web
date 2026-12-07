import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { noAccess, rightsFromApi } from "@/lib/access";
import { API, apiTransaction, openAt, serveCash, server, text } from "./cashTesting";
import type { Sent } from "./cashTesting";

const sent: Sent[] = [];
serveCash(sent);

const cashierOnly = {
  ...noAccess,
  rights: rightsFromApi([
    { module: "cash", can_view: true, can_add: true, can_edit: true, can_delete: true },
  ]),
};

describe("CancelTransactionForm", () => {
  it("offers to cancel a manual movement to a role that reviews the accounting", async () => {
    openAt("/fr/cash/projects/3?view=9");

    const dialog = within(await screen.findByRole("dialog", { name: text.detailTitle }));
    expect(dialog.getByRole("link", { name: text.cancel.action })).toHaveAttribute(
      "href",
      "/fr/cash/projects/3?cancel=9",
    );
  });

  it("offers no cancel to a role without the accounting edit right", async () => {
    openAt("/fr/cash/projects/3?view=9", cashierOnly);

    const dialog = within(await screen.findByRole("dialog", { name: text.detailTitle }));
    expect(dialog.queryByRole("link", { name: text.cancel.action })).toBeNull();
  });

  it("cancels the movement with the reason given, once confirmed", async () => {
    const user = userEvent.setup();
    openAt("/fr/cash/projects/3?cancel=9");

    const dialog = within(await screen.findByRole("dialog", { name: text.cancel.title }));
    expect(dialog.getByText(/Gasoil groupe/)).toBeVisible();
    expect(sent).toEqual([]);

    await user.type(dialog.getByLabelText(text.fields.cancelReason), "Saisie en double");
    await user.click(dialog.getByRole("button", { name: text.cancel.confirm }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/cash-transactions/9/cancel/",
          body: { reason: "Saisie en double" },
          key: null,
        },
      ]),
    );
  });

  it("shows a cancelled movement with who cancelled it and why, and no way to change it", async () => {
    server.use(
      http.get(`${API}/cash-transactions/9/`, () =>
        HttpResponse.json({
          ...apiTransaction,
          status: "cancelled",
          cancelled_at: "2026-11-30T10:00:00Z",
          cancelled_by_name: "Sidi",
          cancel_reason: "Saisie en double",
        }),
      ),
    );
    openAt("/fr/cash/projects/3?view=9");

    const dialog = within(await screen.findByRole("dialog", { name: text.detailTitle }));
    expect(dialog.getByText(/Annulé par Sidi/)).toBeVisible();
    expect(dialog.getByText("Saisie en double")).toBeVisible();
    expect(dialog.queryByRole("link")).toBeNull();
  });
});
