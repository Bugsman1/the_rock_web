import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format";
import {
  API,
  apiDailyBalance,
  common,
  openAt,
  receptionist,
  serveDailyCash,
  server,
  text,
} from "./dailyCashTesting";
import type { Sent } from "./dailyCashTesting";

const sent: Sent[] = [];
serveDailyCash(sent);

const spaced = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");
const projectTitle = (name: string) => common.projectTitle.replace("{name}", name);

describe("DailyCashScreen", () => {
  it("shows each project's daily cash with what can still be spent", async () => {
    openAt("/fr/daily-cash");

    expect(await screen.findByRole("heading", { name: projectTitle("Sfariyat 1") })).toBeVisible();
    expect(screen.getAllByText(text.balances.available)[0]?.nextElementSibling).toHaveTextContent(
      spaced(14000),
    );
  });

  it("goes straight to the only project's daily cash", async () => {
    server.use(http.get(`${API}/daily-cash/balance/`, () => HttpResponse.json([apiDailyBalance])));
    const router = openAt("/fr/daily-cash");

    expect(await screen.findByRole("heading", { name: projectTitle("Zouérat 1") })).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/daily-cash/projects/3");
  });
});

describe("DailyCashProjectScreen", () => {
  it("lists the fundings and the spends with their sign and status", async () => {
    openAt("/fr/daily-cash/projects/3");

    expect(await screen.findByText(`−${spaced(1500)}`)).toBeVisible();
    expect(screen.getByText(`+${spaced(20000)}`)).toBeVisible();
    expect(screen.getByText("Thé et sucre")).toBeVisible();
    expect(screen.getByText(text.types.income)).toBeVisible();
  });

  it("records a spend of the project", async () => {
    const user = userEvent.setup();
    openAt("/fr/daily-cash/projects/3", receptionist);

    await user.click(await screen.findByRole("link", { name: text.recordSpend }));
    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.amount), "800");
    await user.type(dialog.getByLabelText(text.fields.description), "Pain");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "POST",
          path: "/daily-cash/",
          body: {
            project: 3,
            amount: "800",
            transaction_date: expect.any(String),
            description: "Pain",
          },
          key: expect.any(String),
        },
      ]),
    );
  });

  it("shows the backend's refusal when the spend is more than what is available", async () => {
    server.use(
      http.post(`${API}/daily-cash/`, () =>
        HttpResponse.json({ amount: ["Montant supérieur au disponible."] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/daily-cash/projects/3?new=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.amount), "99000");
    await user.type(dialog.getByLabelText(text.fields.description), "Pain");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    expect(await dialog.findByText("Montant supérieur au disponible.")).toBeVisible();
  });

  it("requires an amount and a description", async () => {
    const user = userEvent.setup();
    openAt("/fr/daily-cash/projects/3?new=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    expect(await dialog.findByText(common.validation.required)).toBeVisible();
    expect(dialog.getByText(text.form.amountInvalid)).toBeVisible();
    expect(sent).toEqual([]);
  });

  it("edits a pending spend from its saved values", async () => {
    const user = userEvent.setup();
    openAt("/fr/daily-cash/projects/3?edit=21");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    expect(dialog.getByLabelText(text.fields.description)).toHaveValue("Thé et sucre");
    await user.clear(dialog.getByLabelText(text.fields.amount));
    await user.type(dialog.getByLabelText(text.fields.amount), "1200");
    await user.click(dialog.getByRole("button", { name: text.form.save }));

    await waitFor(() =>
      expect(sent).toEqual([
        expect.objectContaining({
          method: "PATCH",
          path: "/daily-cash/21/",
          body: expect.objectContaining({ amount: "1200", description: "Thé et sucre" }),
        }),
      ]),
    );
  });

  it("deletes a pending spend only once confirmed", async () => {
    const user = userEvent.setup();
    openAt("/fr/daily-cash/projects/3?delete=21");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    expect(sent).toEqual([]);
    await user.click(dialog.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() =>
      expect(sent).toEqual([
        expect.objectContaining({ method: "DELETE", path: "/daily-cash/21/" }),
      ]),
    );
  });

  it("never opens a funding for change", async () => {
    openAt("/fr/daily-cash/projects/3?edit=20");

    expect(await screen.findByText(`+${spaced(20000)}`)).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("lets a receptionist spend but not change or delete a spend", async () => {
    openAt("/fr/daily-cash/projects/3?edit=21", receptionist);

    expect(await screen.findByRole("link", { name: text.recordSpend })).toBeVisible();
    expect(screen.queryByRole("link", { name: /Modifier/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Supprimer/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
