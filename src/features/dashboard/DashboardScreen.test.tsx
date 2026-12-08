import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { noAccess } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { DashboardScreen, dashboardLoader } from "./DashboardScreen";
import { apiAttention, apiProjectAttention, apiToday } from "./dashboardTesting";

const API = `${window.location.origin}/api/v1`;
const server = setupServer();
const text = messages.dashboard;
let attentionAsked: (string | null)[] = [];
let daysAsked: (string | null)[] = [];

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  attentionAsked = [];
  daysAsked = [];
  server.use(
    http.get(`${API}/dashboard/today/`, ({ request }) => {
      daysAsked.push(new URL(request.url).searchParams.get("date"));
      return HttpResponse.json(apiToday);
    }),
    http.get(`${API}/dashboard/attention/`, ({ request }) => {
      const project = new URL(request.url).searchParams.get("project");
      attentionAsked.push(project);
      return HttpResponse.json(project === "3" ? apiAttention : { ...apiAttention, projects: [] });
    }),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function openAt(path: string) {
  const router = createMemoryRouter(
    [{ path: "/:locale/dashboard", loader: dashboardLoader, element: <DashboardScreen /> }],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <AccessContext value={{ ...noAccess, superuser: true }}>
        <RouterProvider router={router} />
      </AccessContext>
    </IntlProvider>,
  );

  return router;
}

const spaced = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");

describe("DashboardScreen", () => {
  it("opens on the first project with what is waiting and today's figures", async () => {
    openAt("/fr/dashboard");

    expect(await screen.findByRole("combobox", { name: messages.common.project })).toHaveValue("3");
    const waiting = within(
      screen.getByRole("heading", { name: text.attention.title }).closest("section") ??
        document.body,
    );
    expect(
      waiting.getByRole("link", { name: /2 broyages en cours depuis longtemps/ }),
    ).toHaveAttribute("href", "/fr/milling/projects/3");
    expect(waiting.getByRole("link", { name: /5 expéditions à régler/ })).toBeVisible();
    expect(
      waiting.getByRole("link", { name: /3 mouvements de caisse à approuver/ }),
    ).toHaveAttribute("href", "/fr/accounting/projects/3");
    expect(screen.getByText(text.today.bags.notGround).nextElementSibling).toHaveTextContent("300");
    expect(screen.getByText("Carburant")).toBeVisible();
    expect(screen.getAllByText(spaced(12000)).length).toBeGreaterThan(0);
    expect(attentionAsked).toEqual(["3"]);
  });

  it("leads the transports not paid to the drivers to the project's Caisse", async () => {
    server.use(
      http.get(`${API}/dashboard/attention/`, () =>
        HttpResponse.json({
          ...apiAttention,
          projects: [{ ...apiProjectAttention, unpaid_transport: { count: 2, amount: "2200.00" } }],
        }),
      ),
    );
    openAt("/fr/dashboard");

    expect(
      await screen.findByRole("link", { name: /2 transports non payés aux chauffeurs/ }),
    ).toHaveAttribute("href", "/fr/cash/projects/3");
  });

  it("shows the day chosen in the date field, never a later one", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/dashboard?project=3&date=2099-01-01");

    const day = await screen.findByLabelText(text.day);
    expect(daysAsked).toEqual([null]);
    expect(day).toHaveValue("05/12/2026");

    await user.clear(day);
    await user.type(day, "01012099");
    expect(screen.getByText(text.dayLater)).toBeVisible();
    expect(router.state.location.search).toBe("?project=3&date=2099-01-01");

    await user.clear(day);
    await user.type(day, "04122026");
    await waitFor(() => expect(router.state.location.search).toBe("?project=3&date=2026-12-04"));
    expect(daysAsked.at(-1)).toBe("2026-12-04");
  });

  it("changes the project from the dropdown, keeping the day", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/dashboard");

    await user.selectOptions(
      await screen.findByRole("combobox", { name: messages.common.project }),
      "4",
    );

    expect(await screen.findByText(text.attention.empty)).toBeVisible();
    expect(router.state.location.search).toBe("?project=4&date=2026-12-05");
    expect(screen.getByText(text.today.grinders.total).nextElementSibling).toHaveTextContent("8");
    expect(screen.queryByText(text.today.bags.title)).toBeNull();
  });
});
