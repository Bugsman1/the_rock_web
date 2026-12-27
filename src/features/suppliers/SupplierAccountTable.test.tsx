import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import { API, openAt, serveSuppliers, server, text } from "./suppliersTesting";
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
});
