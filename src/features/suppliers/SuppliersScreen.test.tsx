import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { API, common, openAt, page, serveSuppliers, server, text } from "./suppliersTesting";
import type { Sent } from "./suppliersTesting";

const sent: Sent[] = [];

serveSuppliers(sent);

const projectTitle = (name: string) => common.projectTitle.replace("{name}", name);

function cardOf(heading: HTMLElement) {
  const card = heading.closest("section");
  if (card === null) throw new Error("card missing");
  return card;
}

const zouerat = { id: 3, name: "Zouérat 1", site: "zouerat", status: "active", capital: "0.00" };

describe("SuppliersScreen", () => {
  it("shows one card per project with the backend's summary of its suppliers", async () => {
    server.use(
      http.get(`${API}/suppliers/summary/`, () =>
        HttpResponse.json([
          {
            project: 3,
            project_name: "Zouérat 1",
            supplier_count: 4,
            paid_amount: "1000.00",
            delivered_amount: "1300.00",
            owed_amount: "500.00",
            advance_amount: "200.00",
          },
        ]),
      ),
    );
    openAt("/fr/suppliers");

    const zoueratCard = cardOf(
      await screen.findByRole("heading", { name: projectTitle("Zouérat 1") }),
    );
    expect(within(zoueratCard).getByRole("link", { name: common.openProject })).toHaveAttribute(
      "href",
      "/fr/suppliers/projects/3",
    );
    expect(zoueratCard).toHaveTextContent(`${text.supplierCount}4`);
    expect(zoueratCard).toHaveTextContent(`${text.fields.paid}1 000`);
    expect(zoueratCard).toHaveTextContent(`${text.fields.delivered}1 300`);
    expect(zoueratCard).toHaveTextContent(`${text.status.owed}500`);
    expect(zoueratCard).toHaveTextContent(`${text.status.advance}200`);
    expect(
      cardOf(screen.getByRole("heading", { name: projectTitle("Sfariyat 1") })),
    ).toHaveTextContent(`${text.supplierCount}0`);
  });

  it("opens the only project in service straight away", async () => {
    server.use(http.get(`${API}/projects/`, () => page([zouerat])));
    const router = openAt("/fr/suppliers");

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/suppliers/projects/3"));
  });

  it("says when there is no project in service", async () => {
    server.use(http.get(`${API}/projects/`, () => page([])));
    openAt("/fr/suppliers");

    expect(await screen.findByText(text.noProjects)).toBeVisible();
  });
});
