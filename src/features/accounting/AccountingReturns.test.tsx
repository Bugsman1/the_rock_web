import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import {
  API,
  listedReturns,
  openAt,
  page,
  server,
  serveAccounting,
  shipmentReturn,
  text,
} from "./accountingTesting";
import type { Asked, Sent } from "./accountingTesting";

const asked: Asked = {};
const sent: Sent[] = [];
serveAccounting(asked, sent);

const period = "from=2026-11-01&to=2026-11-30";

async function openReturns() {
  await userEvent.setup().click(await screen.findByRole("tab", { name: text.returns }));
  await screen.findByRole("heading", { name: text.shipmentReturns.title });
  return within(
    screen.getByRole("heading", { name: text.shipmentReturns.title }).closest("section") ??
      document.body,
  );
}

describe("ReturnsPanel", () => {
  it("asks the backend for the project's returns in pages, and those waiting apart", async () => {
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    expect(asked.returns?.get("project")).toBe("3");
    expect(asked.returns?.get("page_size")).toBe("25");
    expect(asked.returns?.has("awaiting_action")).toBe(false);
    expect(asked.waitingReturns?.get("awaiting_action")).toBe("true");
    expect(returns.getAllByRole("row").slice(1)).toHaveLength(3);
  });

  it("shows only the returns waiting for action once that filter is chosen", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    const waiting = returns.getByRole("button", {
      name: new RegExp(text.shipmentReturns.filters.waiting),
    });
    expect(waiting).toHaveTextContent("2");
    await user.click(waiting);

    const rows = returns.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.textContent)).not.toContainEqual(
      expect.stringContaining("SHP-00053"),
    );
  });

  it("shows only the shipments that did not return their costs and await their return", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    expect(asked.costsNotReturned?.get("costs_not_returned")).toBe("true");
    expect(asked.costsNotReturned?.get("project")).toBe("3");
    const costsNotReturned = returns.getByRole("button", {
      name: new RegExp(text.shipmentReturns.filters.costsNotReturned),
    });
    expect(costsNotReturned).toHaveTextContent("1");
    await user.click(costsNotReturned);

    const rows = returns.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("SHP-00052");
  });

  it("previews the shipments that did not return their costs as a PDF", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/settlement-returns/pdf/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", { headers: { "Content-Type": "application/pdf" } });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:returns");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    const pdfLabel = text.shipmentReturns.pdfLabel;
    expect(returns.queryByRole("button", { name: pdfLabel })).not.toBeInTheDocument();
    await user.click(
      returns.getByRole("button", {
        name: new RegExp(text.shipmentReturns.filters.costsNotReturned),
      }),
    );
    await user.click(returns.getByRole("button", { name: pdfLabel }));

    expect(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    ).toBeVisible();
    expect(requested?.searchParams.get("project")).toBe("3");
    expect(requested?.searchParams.get("costs_not_returned")).toBe("true");
    expect(requested?.searchParams.get("return_entered")).toBe("false");
    expect(requested?.searchParams.get("lang")).toBe("fr");
    expect(requested?.searchParams.get("format")).toBe("pdf");
  });

  it("says when the PDF of the shipments that did not return their costs failed", async () => {
    server.use(
      http.get(`${API}/settlement-returns/pdf/`, () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    await user.click(
      returns.getByRole("button", {
        name: new RegExp(text.shipmentReturns.filters.costsNotReturned),
      }),
    );
    await user.click(returns.getByRole("button", { name: text.shipmentReturns.pdfLabel }));

    expect(await returns.findByText(text.shipmentReturns.pdfFailed)).toBeVisible();
  });

  it("opens a return from the address even when it is not on the page shown", async () => {
    server.use(http.get(`${API}/settlement-returns/`, () => page([])));
    openAt(`/fr/accounting/projects/3?${period}&return=4:52`);

    expect(
      await screen.findByRole("dialog", { name: "Retour de l'expédition SHP-00052" }),
    ).toBeVisible();
  });

  it("shows each return's client with its phone", async () => {
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    expect(returns.getByRole("columnheader", { name: text.shipmentReturns.phone })).toBeVisible();
    const [first] = returns.getAllByRole("row").slice(1);
    expect(first).toHaveTextContent("Ahmed");
    expect(first).toHaveTextContent("+222 22 41 18 30");
  });

  it("shows the profit of a return above its cost and the status of its income", async () => {
    server.use(
      http.get(`${API}/settlement-returns/`, () =>
        page([
          {
            ...listedReturns[0],
            ...shipmentReturn(54, "SHP-00054", "36000.00"),
            profit_cash_transaction: 41,
            profit_cash_status: "pending",
          },
        ]),
      ),
    );
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    const headers = returns.getAllByRole("columnheader").map((cell) => cell.textContent);
    const [row] = returns.getAllByRole("row").slice(1);
    const cells = within(row ?? document.body)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);

    expect(cells[headers.indexOf(text.shipmentReturns.loss)]).toBe(formatMoney(0, "fr"));
    expect(cells[headers.indexOf(text.shipmentReturns.profit)]).toBe(formatMoney(6000, "fr"));
    expect(cells[headers.indexOf(text.shipmentReturns.profitStatus)]).toBe(
      messages.cash.statuses.pending,
    );
  });

  it("enters a shipment's return, above its cost too, never negative, and locks a rejected one", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    const returns = await openReturns();
    expect(returns.getAllByRole("link", { name: /Saisir le retour/ })).toHaveLength(1);
    expect(
      returns.getByRole("link", { name: "Modifier le retour de SHP-00053" }),
    ).toHaveTextContent("Modifier le retour");
    expect(returns.queryByRole("link", { name: /le retour de SHP-00055/ })).toBeNull();

    await user.click(returns.getByRole("link", { name: /Saisir le retour de SHP-00052/ }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Retour de l'expédition SHP-00052" }),
    );

    await user.type(dialog.getByLabelText(text.shipmentReturns.return), "-1");
    await user.click(dialog.getByRole("button", { name: text.shipmentReturns.save }));
    expect(await dialog.findByText(text.shipmentReturns.returnInvalid)).toBeVisible();
    expect(sent).toEqual([]);

    await user.clear(dialog.getByLabelText(text.shipmentReturns.return));
    await user.type(dialog.getByLabelText(text.shipmentReturns.return), "31000");
    await user.click(dialog.getByRole("button", { name: text.shipmentReturns.save }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: "PATCH",
          path: "/settlements/4/shipments/52/return/",
          body: { return_amount: "31000" },
        },
      ]),
    );
  });
});
