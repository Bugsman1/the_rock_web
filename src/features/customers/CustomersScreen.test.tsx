import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import {
  apiProjects,
  CUSTOMERS_URL,
  openAt,
  PROJECTS_URL,
  serveCustomers,
  server,
} from "./customersTesting";

serveCustomers();

const projectTitle = (name: string) => messages.common.projectTitle.replace("{name}", name);

function cardOf(heading: HTMLElement) {
  const card = heading.closest("section");
  if (card === null) throw new Error("card missing");
  return card;
}

describe("CustomersScreen", () => {
  it("shows one card per project with the number of its own customers", async () => {
    server.use(
      http.get(CUSTOMERS_URL, ({ request }) => {
        const project = new URL(request.url).searchParams.get("project");
        return HttpResponse.json({ count: project === "3" ? 12 : 4, results: [] });
      }),
    );
    openAt("/fr/customers");

    const zouerat = cardOf(await screen.findByRole("heading", { name: projectTitle("Zouérat 1") }));
    expect(
      within(zouerat).getByRole("link", { name: messages.common.openProject }),
    ).toHaveAttribute("href", "/fr/customers/projects/3");
    expect(zouerat).toHaveTextContent(`${messages.customers.customerCount}12`);
    expect(
      cardOf(screen.getByRole("heading", { name: projectTitle("Sfariyat 1") })),
    ).toHaveTextContent(`${messages.customers.customerCount}4`);
  });

  it("opens the only project in service straight away", async () => {
    server.use(
      http.get(PROJECTS_URL, () => HttpResponse.json({ count: 1, results: [apiProjects[0]] })),
      http.get(CUSTOMERS_URL, () => HttpResponse.json({ count: 0, results: [] })),
    );
    const router = openAt("/fr/customers");

    await waitFor(() => expect(router.state.location.pathname).toBe("/fr/customers/projects/3"));
  });

  it("says when there is no project in service", async () => {
    server.use(http.get(PROJECTS_URL, () => HttpResponse.json({ count: 0, results: [] })));
    openAt("/fr/customers");

    expect(await screen.findByText(messages.customers.noProjects)).toBeVisible();
  });
});
