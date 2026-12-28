import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import {
  API,
  apiDelivery,
  deliveryEntry,
  openAt,
  paymentEntry,
  serveSuppliers,
  server,
  text,
} from "./suppliersTesting";
import type { Sent } from "./suppliersTesting";

const sent: Sent[] = [];
serveSuppliers(sent);

describe("SupplierAccountTable", () => {
  it("previews a delivery's invoice in the interface's language", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/supplier-deliveries/4/invoice/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="LIV-2026-0001.pdf"',
          },
        });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:delivery");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt("/fr/suppliers/5");

    await user.click(
      await screen.findByRole("button", { name: "Facture de la livraison du 12/10/2026 10:00" }),
    );

    const preview = within(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    );
    expect(requested?.searchParams.get("lang")).toBe("fr");
    expect(requested?.searchParams.get("format")).toBe("pdf");
    expect(preview.getByRole("link", { name: messages.common.pdf.download })).toHaveAttribute(
      "download",
      "LIV-2026-0001.pdf",
    );
  });

  it("says when the invoice could not be downloaded", async () => {
    server.use(
      http.get(
        `${API}/supplier-deliveries/4/invoice/`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/suppliers/5");

    await user.click(await screen.findByRole("button", { name: /Facture de la livraison/ }));

    await waitFor(() => expect(screen.getByText(text.account.invoiceFailed)).toBeVisible());
  });

  it("offers no invoice on a payment", async () => {
    openAt("/fr/suppliers/5");

    await screen.findByRole("button", { name: /Facture de la livraison/ });
    expect(screen.getAllByRole("button", { name: /Facture de la livraison/ })).toHaveLength(1);
  });

  it.each([
    ["newest first, as the history lists them", [88, 87]],
    ["oldest first, as the statement lists them", [87, 88]],
  ])("gives a group the balance after all of it, %s", async (_, ids) => {
    const lines = {
      87: { ...deliveryEntry, id: 87, batch: "b", amount: "1000.00", balance: "-145200.00" },
      88: { ...deliveryEntry, id: 88, batch: "b", amount: "10000.00", balance: "-155200.00" },
    };
    server.use(
      http.get(`${API}/suppliers/5/history/`, () =>
        HttpResponse.json(ids.map((id) => lines[id as 87 | 88])),
      ),
    );
    openAt("/fr/suppliers/5");

    await screen.findByRole("button", { expanded: false, name: /12\/10\/2026/ });
    const cells = within(screen.getAllByRole("row")[1] as HTMLElement).getAllByRole("cell");

    expect(cells[3]).toHaveTextContent(formatMoney(-11000, "fr"), { normalizeWhitespace: false });
    expect(cells[4]).toHaveTextContent(formatMoney(-155200, "fr"), { normalizeWhitespace: false });
  });

  it("groups a batch's deliveries and invoices all of it, listed or not", async () => {
    const batch = "0b8f0e9a-5b0a-4c57-9a57-3f4f4e1a2b3c";
    let listed: string | null = null;
    let invoiced: string | null = null;
    server.use(
      http.get(`${API}/suppliers/5/history/`, () =>
        HttpResponse.json([
          { ...deliveryEntry, batch },
          paymentEntry,
          { ...deliveryEntry, id: 9, batch, balance: "-1600.00" },
        ]),
      ),
      http.get(`${API}/supplier-deliveries/`, ({ request }) => {
        listed = new URL(request.url).search;
        return HttpResponse.json({
          count: 3,
          results: [4, 9, 10].map((id) => ({ ...apiDelivery, id, batch })),
        });
      }),
      http.get(`${API}/supplier-deliveries/invoice/`, ({ request }) => {
        invoiced = new URL(request.url).searchParams.get("ids");
        return HttpResponse.json({ ids: ["Refusée."] }, { status: 400 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/suppliers/5");

    const toggle = await screen.findByRole("button", { expanded: false, name: /12\/10\/2026/ });
    // The head, the group and the payment: the group's lines are folded into it.
    expect(screen.getAllByRole("row")).toHaveLength(3);
    await user.click(toggle);
    expect(screen.getAllByRole("row")).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: /Facture groupée/ }));

    expect(await screen.findByText("Refusée.")).toBeVisible();
    expect(listed).toBe(`?batch=${batch}&page_size=100`);
    expect(invoiced).toBe("4,9,10");
  });
});
