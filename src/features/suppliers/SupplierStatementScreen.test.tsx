import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { API, cellsOf, kinds, openAt, serveSuppliers, server, text } from "./suppliersTesting";
import type { Sent } from "./suppliersTesting";

const sent: Sent[] = [];

serveSuppliers(sent);

const money = (amount: number) => formatMoney(amount, "fr");
const totals = messages.account.statement;
const title = text.statement.title.replace("{name}", "Sidi Fournitures");

describe("SupplierStatementScreen", () => {
  it("opens from the supplier page", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/suppliers/5");

    await user.click(await screen.findByRole("link", { name: text.statement.open }));

    expect(await screen.findByRole("heading", { name: title })).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/suppliers/5/statement");
  });

  it("shows the period's balances, quantities and operations as the backend computed them", async () => {
    openAt("/fr/suppliers/5/statement");

    expect(await screen.findByRole("heading", { name: title })).toBeVisible();
    expect(screen.getByText(totals.opening).nextElementSibling).toHaveTextContent(money(200));
    expect(screen.getByText(totals.closing).nextElementSibling).toHaveTextContent(money(-100));
    expect(cellsOf(screen.getAllByRole("row")[1])).toEqual([
      kinds.mercury,
      "Zouérat 1",
      "100",
      money(1300),
    ]);
    expect(screen.getByText("Avance")).toBeVisible();
    expect(screen.queryByRole("link", { name: /Modifier/ })).toBeNull();
  });

  it("asks the backend for the chosen period", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/suppliers/5/statement/`, ({ request }) => {
        requested = new URL(request.url);
        return HttpResponse.json({ message: "stop" }, { status: 404 });
      }),
    );
    openAt("/fr/suppliers/5/statement?from=2026-10-01&to=2026-10-31");

    await waitFor(() => expect(requested).toBeDefined());
    expect(requested?.searchParams.get("date__gte")).toBe("2026-10-01");
    expect(requested?.searchParams.get("date__lte")).toBe("2026-10-31");
  });

  it("prints the statement as a PDF in the interface's language", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/suppliers/5/statement/pdf/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", { headers: { "Content-Type": "application/pdf" } });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:statement");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt("/fr/suppliers/5/statement?from=2026-10-01");

    await user.click(await screen.findByRole("button", { name: totals.pdfLabel }));

    expect(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    ).toBeVisible();
    expect(requested?.searchParams.get("lang")).toBe("fr");
    expect(requested?.searchParams.get("date__gte")).toBe("2026-10-01");
  });

  it("says when the PDF could not be downloaded", async () => {
    server.use(
      http.get(`${API}/suppliers/5/statement/pdf/`, () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    openAt("/fr/suppliers/5/statement");

    await user.click(await screen.findByRole("button", { name: totals.pdfLabel }));

    await waitFor(() => expect(screen.getByText(totals.pdfFailed)).toBeVisible());
  });
});
