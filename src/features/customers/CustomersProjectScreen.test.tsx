import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { rightsFromApi } from "@/lib/access";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import {
  answerList,
  apiCustomers,
  CUSTOMERS_URL,
  openAt,
  serveCustomers,
  server,
} from "./customersTesting";

serveCustomers();

async function shownRows() {
  const table = await screen.findByRole("table");
  const [, ...rows] = within(table).getAllByRole("row");

  return rows;
}

async function shownNames() {
  return (await shownRows()).map((row) => within(row).getAllByRole("cell")[0]?.textContent);
}

describe("CustomersProjectScreen", () => {
  it("opens no client page for a role that cannot see debts", async () => {
    answerList(2, apiCustomers);
    openAt("/fr/customers/projects/3", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([{ module: "customers", can_view: true }]),
    });

    expect(await shownNames()).toEqual(["Ahmed", "Fatima"]);
    expect(screen.queryByRole("link", { name: "Ahmed" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: messages.customers.fields.debt }),
    ).not.toBeInTheDocument();
  });

  it("shows each customer's remaining debt from the backend", async () => {
    answerList(2, apiCustomers);
    openAt("/fr/customers/projects/3");

    const [ahmed, fatima] = (await shownRows()).map((row) =>
      row.querySelector("td:nth-child(4)")?.textContent?.replace(/\s/g, " "),
    );

    expect(
      screen.getByRole("columnheader", { name: messages.customers.fields.debt }),
    ).toBeVisible();
    expect(ahmed).toBe(formatMoney(40000, "fr").replace(/\s/g, " "));
    expect(fatima).toBe("0");
  });

  it("shows a dash, never a wrong number, when the server sends no debt", async () => {
    answerList(1, [{ ...apiCustomers[0], debt_remaining: undefined }]);
    openAt("/fr/customers/projects/3");

    const [ahmed] = await shownRows();

    expect(ahmed?.querySelector("td:nth-child(4)")).toHaveTextContent("—");
  });

  it("lists the project's customers with the total and an edit link that keeps the list", async () => {
    const seen = answerList(52, apiCustomers);
    openAt("/fr/customers/projects/3?q=a&page=2");

    expect(await shownNames()).toEqual(["Ahmed", "Fatima"]);
    expect(seen.at(-1)?.searchParams.get("project")).toBe("3");
    expect(
      screen.getByRole("heading", {
        name: messages.common.projectTitle.replace("{name}", "Zouérat 1"),
      }),
    ).toBeVisible();
    expect(screen.getByText(messages.customers.customerCount).parentElement).toHaveTextContent(
      "52",
    );
    expect(screen.getByRole("link", { name: /Retour/ })).toHaveAttribute("href", "/fr/customers");
    expect(screen.getByRole("link", { name: "Ahmed" })).toHaveAttribute("href", "/fr/customers/1");
    expect(screen.getByRole("link", { name: "Modifier Fatima" })).toHaveAttribute(
      "href",
      "/fr/customers/projects/3?q=a&page=2&edit=2",
    );
  });

  it("shows a view-only role the customers with no way to add or edit them", async () => {
    answerList(52, apiCustomers);
    openAt("/fr/customers/projects/3?new=1", {
      userId: "",
      superuser: false,
      rights: rightsFromApi([{ module: "customers", can_view: true }]),
    });

    expect(await shownNames()).toEqual(["Ahmed", "Fatima"]);
    expect(screen.queryByRole("link", { name: messages.customers.new })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Modifier Fatima" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Fatima" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("searches on the server once the user stops typing", async () => {
    const seen = answerList(2, apiCustomers);
    const user = userEvent.setup();
    const router = openAt("/fr/customers/projects/3");

    await user.type(await screen.findByLabelText(messages.common.search), "fati");

    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=fati");
    });
    expect(seen.at(-1)?.searchParams.get("search")).toBe("fati");
    expect(seen.filter((url) => url.searchParams.has("search"))).toHaveLength(1);
  });

  it("keeps the search field focused while the results follow the typing", async () => {
    answerList(2, apiCustomers);
    const user = userEvent.setup();
    const router = openAt("/fr/customers/projects/3");
    const search = await screen.findByLabelText(messages.common.search);

    await user.type(search, "f");
    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=f");
    });

    expect(screen.getByLabelText(messages.common.search)).toHaveFocus();
    await user.keyboard("ati");
    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=fati");
    });
    expect(screen.getByLabelText(messages.common.search)).toHaveValue("fati");
    expect(screen.getByLabelText(messages.common.search)).toHaveFocus();
  });

  it("empties the search field when the list is opened again without a search", async () => {
    answerList(2, apiCustomers);
    const router = openAt("/fr/customers/projects/3?q=fati");

    expect(await screen.findByLabelText(messages.common.search)).toHaveValue("fati");
    await act(() => router.navigate("/fr/customers/projects/3"));

    expect(screen.getByLabelText(messages.common.search)).toHaveValue("");
  });

  it("links to the previous and next pages", async () => {
    answerList(52, apiCustomers);
    openAt("/fr/customers/projects/3?q=a&page=2");

    expect(await screen.findByText("Page 2 sur 3")).toBeVisible();
    expect(screen.getByRole("link", { name: messages.common.previousPage })).toHaveAttribute(
      "href",
      "/fr/customers/projects/3?q=a",
    );
    expect(screen.getByRole("link", { name: messages.common.nextPage })).toHaveAttribute(
      "href",
      "/fr/customers/projects/3?q=a&page=3",
    );
  });

  it("hides the page links when everything fits on one page", async () => {
    answerList(2, apiCustomers);
    openAt("/fr/customers/projects/3");

    await shownNames();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("says when a search finds nothing", async () => {
    answerList(0, []);
    openAt("/fr/customers/projects/3?q=introuvable");

    expect(await screen.findByText(messages.customers.noResults)).toBeVisible();
  });

  it("says when there are no customers at all", async () => {
    answerList(0, []);
    openAt("/fr/customers/projects/3");

    expect(await screen.findByText(messages.customers.empty)).toBeVisible();
  });

  it("opens the edit drawer with the customer and closes it back to the list", async () => {
    answerList(2, apiCustomers);
    server.use(http.get(`${CUSTOMERS_URL}2/`, () => HttpResponse.json(apiCustomers[1])));
    const user = userEvent.setup();
    const router = openAt("/fr/customers/projects/3?q=a&edit=2");

    expect(
      await screen.findByRole("dialog", { name: messages.customers.form.title }),
    ).toBeVisible();
    expect(screen.getByLabelText(messages.customers.fields.name)).toHaveValue("Fatima");

    await user.click(screen.getByRole("button", { name: messages.common.cancel }));

    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=a");
    });
  });

  it("adds a customer to the project from the add drawer and shows the refreshed list", async () => {
    answerList(2, apiCustomers);
    let created: unknown;
    server.use(
      http.post(CUSTOMERS_URL, async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const router = openAt("/fr/customers/projects/3?new=1");

    const drawer = await screen.findByRole("dialog", { name: messages.customers.form.newTitle });
    await user.type(within(drawer).getByLabelText(messages.customers.fields.name), "Sidi");
    await user.type(within(drawer).getByLabelText(messages.customers.fields.phone), "46109325");
    answerList(0, []);
    await user.click(within(drawer).getByRole("button", { name: messages.customers.form.create }));

    await waitFor(() => {
      expect(router.state.location.search).toBe("");
    });
    expect(created).toEqual({ full_name: "Sidi", phone: "+22246109325", project: 3 });
  });
});
