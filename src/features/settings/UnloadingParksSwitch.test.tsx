import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import { noAccess } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { ProjectSettingsScreen, projectLoader } from "./ProjectSettingsScreen";

const API = `${window.location.origin}/api/v1`;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("the unloading parks switch of a project", () => {
  it("saves at once and shows the new state", async () => {
    let on = false;
    let sent: unknown;
    const project = () => ({
      id: 3,
      name: "Zouérat 1",
      status: "active",
      capital: "0.00",
      has_unloading_parks: on,
    });
    server.use(
      http.get(`${API}/projects/3/`, () => HttpResponse.json(project())),
      http.get(`${API}/grinders/`, () => HttpResponse.json({ count: 0, results: [] })),
      http.patch(`${API}/projects/3/`, async ({ request }) => {
        sent = await request.json();
        on = true;
        return HttpResponse.json(project());
      }),
    );
    const router = createMemoryRouter(
      [{ path: "/:project", loader: projectLoader, element: <ProjectSettingsScreen /> }],
      { initialEntries: ["/3"] },
    );
    const user = userEvent.setup();
    render(
      <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
        <AccessContext value={{ ...noAccess, superuser: true }}>
          <ToastProvider anchor={{ current: null }}>
            <RouterProvider router={router} />
          </ToastProvider>
        </AccessContext>
      </IntlProvider>,
    );
    const toggle = await screen.findByRole("switch", {
      name: messages.settings.projects.fields.unloadingParks,
    });
    expect(toggle).not.toBeChecked();

    await user.click(toggle);

    await waitFor(() => expect(sent).toEqual({ has_unloading_parks: true }));
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toBeChecked();
  });
});
