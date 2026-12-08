import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { emptyRights, noAccess } from "@/lib/access";
import type { Access } from "@/lib/access";
import type { ApiSchema } from "@/lib/api/client";
import { AccessContext } from "@/lib/accessContext";
import messages from "@/messages/fr.json";
import { ReportSchedulesScreen, reportSchedulesLoader } from "./ReportSchedulesScreen";

const API = `${window.location.origin}/api/v1`;
const server = setupServer();
const text = messages.settings.reports;
const stamps = { created_at: "2026-09-01T08:00:00Z", updated_at: "2026-09-01T08:00:00Z" };
const admin: Access = { ...noAccess, superuser: true };
const viewer: Access = {
  ...noAccess,
  rights: {
    ...emptyRights(),
    report_schedules: { view: true, add: false, edit: false, delete: false },
  },
};

const apiSchedule: ApiSchema<"ReportSchedule"> = {
  id: 4,
  name: "Directeur",
  phone: "+22222411830",
  send_time: "20:30:00",
  send_date: null,
  weekdays: [0, 4],
  language: "fr",
  is_enabled: true,
  projects: [3],
  project_names: ["Zouérat 1"],
  next_send_at: "2026-12-10T20:30:00Z",
  created_by_name: "Admin",
  ...stamps,
};

const apiDelivery: ApiSchema<"ReportDelivery"> = {
  id: 9,
  schedule: 4,
  schedule_name: "Directeur",
  project: 3,
  project_name: "Zouérat 1",
  phone: "+22222411830",
  due_at: "2026-12-08T20:30:00Z",
  is_manual: false,
  status: "failed",
  attempts: 1,
  error: "Numéro inconnu",
  sent_at: null,
};

const list = (results: readonly object[]) => HttpResponse.json({ count: results.length, results });

let requests: { method: string; path: string; body: unknown }[] = [];

async function bodyOf(request: Request): Promise<unknown> {
  const body = await request.text();

  return body === "" ? null : JSON.parse(body);
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  requests = [];
  const remember = async (request: Request) => {
    requests.push({
      method: request.method,
      path: new URL(request.url).pathname,
      body: await bodyOf(request),
    });
  };
  server.use(
    http.get(`${API}/report-schedules/`, () => list([apiSchedule])),
    http.get(`${API}/report-deliveries/`, () => list([apiDelivery])),
    http.get(`${API}/projects/`, () =>
      list([
        { id: 3, name: "Zouérat 1", site: "zouerat", status: "active", capital: "0.00", ...stamps },
        { id: 5, name: "Ancien", site: "sfariyat", status: "inactive", capital: "0.00", ...stamps },
      ]),
    ),
    http.post(`${API}/report-schedules/`, async ({ request }) => {
      await remember(request);
      return HttpResponse.json({ ...apiSchedule, id: 6 }, { status: 201 });
    }),
    http.patch(`${API}/report-schedules/4/`, async ({ request }) => {
      await remember(request);
      return HttpResponse.json(apiSchedule);
    }),
    http.post(`${API}/report-schedules/4/send/`, async ({ request }) => {
      await remember(request);
      return HttpResponse.json([apiDelivery]);
    }),
    http.delete(`${API}/report-schedules/4/`, async ({ request }) => {
      await remember(request);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function openAt(path: string, access: Access = admin) {
  const router = createMemoryRouter(
    [
      {
        path: "/:locale",
        children: [
          {
            path: "settings/reports",
            loader: reportSchedulesLoader,
            element: <ReportSchedulesScreen />,
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <AccessContext value={access}>
        <RouterProvider router={router} />
      </AccessContext>
    </IntlProvider>,
  );

  return router;
}

function panel(title: string) {
  const section = screen.getByRole("heading", { name: title }).closest("section");

  if (section === null) {
    throw new Error(`no panel ${title}`);
  }

  return within(section);
}

function cells(row: HTMLElement | undefined) {
  return within(row ?? document.body)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
}

describe("ReportSchedulesScreen", () => {
  it("lists each schedule and the latest sends with their errors", async () => {
    openAt("/fr/settings/reports");

    expect(await screen.findByRole("heading", { name: text.title })).toBeVisible();
    const [, schedule] = panel(text.listTitle).getAllByRole("row");
    expect(cells(schedule).slice(0, 5)).toEqual([
      "Directeur",
      "+222 22 41 18 30",
      "20:30",
      `${text.weekdays[0]}, ${text.weekdays[4]}`,
      "Zouérat 1",
    ]);
    expect(cells(schedule)).toContain(text.on);

    const [, delivery] = panel(text.deliveries.title).getAllByRole("row");
    expect(cells(delivery)).toEqual(
      expect.arrayContaining([text.deliveries.scheduled, text.deliveries.failed, "Numéro inconnu"]),
    );
  });

  it("adds a schedule for a WhatsApp number, every day and every project by default", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/settings/reports?new=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    expect(dialog.queryByRole("option", { name: "Ancien" })).toBeNull();
    await user.click(dialog.getByRole("button", { name: text.form.create }));
    expect(await dialog.findAllByText(messages.common.validation.required)).toHaveLength(2);

    await user.type(dialog.getByLabelText(text.fields.phone), "22411830");
    await user.type(dialog.getByLabelText(text.fields.time), "0715");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(requests).toEqual([
      {
        method: "POST",
        path: "/api/v1/report-schedules/",
        body: {
          name: "",
          phone: "+22222411830",
          send_time: "07:15",
          weekdays: [],
          language: "fr",
          is_enabled: true,
          projects: [],
        },
      },
    ]);
  });

  it("shows the backend's refusal under the phone", async () => {
    server.use(
      http.post(`${API}/report-schedules/`, () =>
        HttpResponse.json({ phone: ["Numéro refusé"] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/settings/reports?new=1");

    const dialog = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(dialog.getByLabelText(text.fields.phone), "22411830");
    await user.type(dialog.getByLabelText(text.fields.time), "0715");
    await user.click(dialog.getByRole("button", { name: text.form.create }));

    expect(await dialog.findByText("Numéro refusé")).toBeVisible();
  });

  it("stops a schedule from its edit drawer", async () => {
    const user = userEvent.setup();
    const router = openAt("/fr/settings/reports");

    await user.click(
      await screen.findByRole("link", { name: text.editLabel.replace("{name}", "Directeur") }),
    );
    const dialog = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    expect(dialog.getByLabelText(text.fields.time)).toHaveValue("20:30");
    await user.click(dialog.getByLabelText(text.fields.enabled));
    await user.click(dialog.getByRole("button", { name: text.form.save }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(requests[0]).toMatchObject({
      method: "PATCH",
      path: "/api/v1/report-schedules/4/",
      body: { is_enabled: false, weekdays: [0, 4], projects: [3], send_time: "20:30" },
    });
  });

  it("sends a schedule's reports now", async () => {
    const user = userEvent.setup();
    openAt("/fr/settings/reports");

    await user.click(
      await screen.findByRole("button", { name: text.sendLabel.replace("{name}", "Directeur") }),
    );

    await waitFor(() =>
      expect(requests).toEqual([
        { method: "POST", path: "/api/v1/report-schedules/4/send/", body: null },
      ]),
    );
  });

  it("asks before deleting a schedule", async () => {
    const user = userEvent.setup();
    openAt("/fr/settings/reports?delete=4");

    const dialog = within(await screen.findByRole("dialog", { name: text.remove.title }));
    expect(dialog.getByText(text.remove.question.replace("{name}", "Directeur"))).toBeVisible();
    expect(requests).toEqual([]);
    await user.click(dialog.getByRole("button", { name: messages.common.remove.confirm }));

    await waitFor(() =>
      expect(requests).toEqual([
        { method: "DELETE", path: "/api/v1/report-schedules/4/", body: null },
      ]),
    );
  });

  it("offers nothing to change to a role that can only view", async () => {
    openAt("/fr/settings/reports?new=1", viewer);

    expect(await screen.findByRole("heading", { name: text.title })).toBeVisible();
    expect(screen.queryByRole("link", { name: text.new })).toBeNull();
    expect(screen.queryByRole("button", { name: /Envoyer maintenant/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says when nothing is scheduled or sent yet", async () => {
    server.use(
      http.get(`${API}/report-schedules/`, () => list([])),
      http.get(`${API}/report-deliveries/`, () => list([])),
    );
    openAt("/fr/settings/reports");

    expect(await screen.findByText(text.empty)).toBeVisible();
    expect(screen.getByText(text.deliveries.empty)).toBeVisible();
  });
});
