import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { IntlProvider } from "use-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Grinder, Project } from "@/lib/projects";
import messages from "@/messages/fr.json";
import { ProjectForm } from "./ProjectForm";
import { GrinderForm } from "./GrinderForm";
import { NewGrindersForm } from "./NewGrindersForm";

const api = vi.hoisted(() => ({
  createProject: vi.fn(),
  updateProject: vi.fn(),
  createGrinders: vi.fn(),
  updateGrinder: vi.fn(),
}));

vi.mock("@/lib/projectsApi", () => api);

const onSaved = vi.fn();
const projectText = messages.settings.projects;
const grinderText = messages.settings.grinders;
const zouerat: Project = {
  id: "3",
  name: "Zouérat 1",
  status: "active",
  capital: 0,
  phones: [],
};
const machine7: Grinder = { id: "9", project: "3", number: 7, status: "active" };

beforeEach(() => {
  onSaved.mockReset();
  for (const save of Object.values(api)) {
    save.mockReset();
    save.mockResolvedValue({ ok: true });
  }
});

function inFrench(children: React.ReactNode) {
  return render(
    <RouterProvider
      router={createMemoryRouter([
        {
          path: "*",
          element: (
            <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
              {children}
            </IntlProvider>
          ),
        },
      ])}
    />,
  );
}

function renderProjectForm(project?: Project) {
  return inFrench(<ProjectForm item={project} onSaved={onSaved} onCancel={vi.fn()} />);
}

function renderGrinderForm(grinder: Grinder) {
  return inFrench(
    <GrinderForm project="3" grinder={grinder} onSaved={onSaved} onCancel={vi.fn()} />,
  );
}

function renderNewGrindersForm() {
  return inFrench(
    <NewGrindersForm project="3" nextNumber={8} onSaved={onSaved} onCancel={vi.fn()} />,
  );
}

function phoneField(number: number) {
  return screen.getByLabelText(projectText.fields.phone.replace("{number}", String(number)));
}

async function chooseLogo(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(
    screen.getByLabelText(projectText.fields.logo),
    new File(["logo"], "logo.png", { type: "image/png" }),
  );
}

describe("ProjectForm when adding", () => {
  it("adds the project with its name, status, capital and logo", async () => {
    const user = userEvent.setup();
    renderProjectForm();

    await user.type(screen.getByLabelText(projectText.fields.name), "Sfariyat 3");
    await user.selectOptions(
      screen.getByLabelText(projectText.fields.status),
      messages.activityStatuses.maintenance,
    );
    await user.type(screen.getByLabelText(projectText.fields.capital), "2500000");
    await chooseLogo(user);
    await user.type(phoneField(2), "22 41 18 30");
    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    await waitFor(() => {
      expect(api.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Sfariyat 3",
          status: "maintenance",
          capital: 2500000,
          phones: ["", "22 41 18 30", ""],
        }),
      );
    });
    expect(api.createProject.mock.calls[0]?.[0].logo?.item(0)?.name).toBe("logo.png");
    expect(onSaved).toHaveBeenCalled();
  });

  it("requires a name, a capital and a logo", async () => {
    const user = userEvent.setup();
    renderProjectForm();

    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    expect(await screen.findAllByText(messages.common.validation.required)).toHaveLength(2);
    expect(screen.getByText(projectText.capitalInvalid)).toBeVisible();
    expect(api.createProject).not.toHaveBeenCalled();
  });

  it("shows the errors the server returns and stays open", async () => {
    api.createProject.mockResolvedValue({
      ok: false,
      fieldErrors: { name: "Trop long." },
      failed: false,
    });
    const user = userEvent.setup();
    renderProjectForm();

    await user.type(screen.getByLabelText(projectText.fields.name), "Sfariyat 3");
    await user.type(screen.getByLabelText(projectText.fields.capital), "0");
    await chooseLogo(user);
    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    expect(await screen.findByText("Trop long.")).toBeVisible();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says when saving failed for another reason", async () => {
    api.createProject.mockResolvedValue({ ok: false, fieldErrors: {}, failed: true });
    const user = userEvent.setup();
    renderProjectForm();

    await user.type(screen.getByLabelText(projectText.fields.name), "Sfariyat 3");
    await user.type(screen.getByLabelText(projectText.fields.capital), "0");
    await chooseLogo(user);
    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.common.saveFailed);
  });
});

describe("ProjectForm phones", () => {
  it("refuses a phone that is not a local number, and sends nothing", async () => {
    const user = userEvent.setup();
    renderProjectForm(zouerat);

    await user.type(phoneField(1), "12345678");
    await user.click(screen.getByRole("button", { name: projectText.form.submit }));

    expect(await screen.findByText(messages.common.validation.phoneInvalid)).toBeVisible();
    expect(api.updateProject).not.toHaveBeenCalled();
  });
});

describe("ProjectForm when editing", () => {
  it("starts from the saved project and saves the change", async () => {
    const user = userEvent.setup();
    renderProjectForm({ ...zouerat, phones: ["+222 22 41 18 30"] });

    expect(screen.getByLabelText(projectText.fields.name)).toHaveValue("Zouérat 1");
    expect(phoneField(1)).toHaveValue("+222 22 41 18 30");
    expect(screen.getByLabelText(projectText.fields.capital)).toHaveValue(0);

    await user.clear(screen.getByLabelText(projectText.fields.capital));
    await user.type(screen.getByLabelText(projectText.fields.capital), "800000");
    await user.selectOptions(
      screen.getByLabelText(projectText.fields.status),
      messages.activityStatuses.inactive,
    );
    await user.click(screen.getByRole("button", { name: projectText.form.submit }));

    await waitFor(() => {
      expect(api.updateProject).toHaveBeenCalledWith(
        "3",
        expect.objectContaining({
          name: "Zouérat 1",
          status: "inactive",
          capital: 800000,
          phones: ["+222 22 41 18 30", "", ""],
        }),
      );
    });
    expect(api.createProject).not.toHaveBeenCalled();
  });
});

describe("NewGrindersForm", () => {
  const form = grinderText.form;

  it("hints the next free number and adds the machines of the range", async () => {
    const user = userEvent.setup();
    renderNewGrindersForm();

    expect(screen.getByLabelText(grinderText.fields.from)).toHaveValue(null);
    expect(screen.getByText("Prochain numéro libre : 8")).toBeVisible();
    expect(screen.getByLabelText(grinderText.fields.count)).toHaveValue(1);

    await user.type(screen.getByLabelText(grinderText.fields.from), "8");
    expect(screen.getByText("Machine 8")).toBeVisible();

    await user.clear(screen.getByLabelText(grinderText.fields.count));
    await user.type(screen.getByLabelText(grinderText.fields.count), "20");
    expect(screen.getByText("Machines 8 à 27")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Ajouter les 20 machines" }));

    await waitFor(() => {
      expect(api.createGrinders).toHaveBeenCalledWith(
        "3",
        { from: 8, count: 20, status: "active" },
        expect.any(Function),
      );
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it("rejects an invalid first number or count, and sends nothing", async () => {
    const user = userEvent.setup();
    renderNewGrindersForm();

    await user.type(screen.getByLabelText(grinderText.fields.from), "0");
    await user.clear(screen.getByLabelText(grinderText.fields.count));
    await user.type(screen.getByLabelText(grinderText.fields.count), "101");
    await user.click(screen.getByRole("button", { name: "Ajouter la machine" }));

    expect(await screen.findByText(form.errors.numberInvalid)).toBeVisible();
    expect(screen.getByText(form.errors.countInvalid)).toBeVisible();
    expect(api.createGrinders).not.toHaveBeenCalled();
  });

  it("names the numbers already used in the project", async () => {
    api.createGrinders.mockImplementation(
      (_project: string, _values: unknown, numbersTaken: (numbers: number[]) => string) => ({
        ok: false,
        fieldErrors: { from: numbersTaken([8, 9]) },
        failed: false,
      }),
    );
    const user = userEvent.setup();
    renderNewGrindersForm();

    await user.type(screen.getByLabelText(grinderText.fields.from), "8");
    await user.click(screen.getByRole("button", { name: "Ajouter la machine" }));

    expect(await screen.findByText("Déjà utilisés dans ce projet : 8, 9")).toBeVisible();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("GrinderForm when editing", () => {
  it("starts from the saved machine and saves its new status", async () => {
    const user = userEvent.setup();
    renderGrinderForm(machine7);

    expect(screen.getByLabelText(grinderText.fields.number)).toHaveValue(7);

    await user.selectOptions(
      screen.getByLabelText(grinderText.fields.status),
      messages.activityStatuses.maintenance,
    );
    await user.click(screen.getByRole("button", { name: grinderText.form.submit }));

    await waitFor(() => {
      expect(api.updateGrinder).toHaveBeenCalledWith(
        "3",
        "9",
        { number: 7, status: "maintenance" },
        grinderText.form.errors.numberTaken,
      );
    });
  });
});
