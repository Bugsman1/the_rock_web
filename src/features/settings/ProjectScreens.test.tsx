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
  site: "zouerat",
  status: "active",
  capital: 0,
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

describe("ProjectForm when adding", () => {
  it("adds the project with its name, place, status and capital", async () => {
    const user = userEvent.setup();
    renderProjectForm();

    await user.type(screen.getByLabelText(projectText.fields.name), "Sfariyat 3");
    await user.selectOptions(
      screen.getByLabelText(projectText.fields.site),
      messages.sites.sfariyat,
    );
    await user.selectOptions(
      screen.getByLabelText(projectText.fields.status),
      messages.activityStatuses.maintenance,
    );
    await user.type(screen.getByLabelText(projectText.fields.capital), "2500000");
    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    await waitFor(() => {
      expect(api.createProject).toHaveBeenCalledWith({
        name: "Sfariyat 3",
        site: "sfariyat",
        status: "maintenance",
        capital: 2500000,
      });
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it("requires a name and a capital", async () => {
    const user = userEvent.setup();
    renderProjectForm();

    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    expect(await screen.findByText(messages.common.validation.required)).toBeVisible();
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
    await user.click(screen.getByRole("button", { name: projectText.form.create }));

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.common.saveFailed);
  });
});

describe("ProjectForm when editing", () => {
  it("starts from the saved project and saves the change", async () => {
    const user = userEvent.setup();
    renderProjectForm(zouerat);

    expect(screen.getByLabelText(projectText.fields.name)).toHaveValue("Zouérat 1");
    expect(screen.getByLabelText(projectText.fields.site)).toHaveValue("zouerat");
    expect(screen.getByLabelText(projectText.fields.capital)).toHaveValue(0);

    await user.clear(screen.getByLabelText(projectText.fields.capital));
    await user.type(screen.getByLabelText(projectText.fields.capital), "800000");
    await user.selectOptions(
      screen.getByLabelText(projectText.fields.status),
      messages.activityStatuses.inactive,
    );
    await user.click(screen.getByRole("button", { name: projectText.form.submit }));

    await waitFor(() => {
      expect(api.updateProject).toHaveBeenCalledWith("3", {
        name: "Zouérat 1",
        site: "zouerat",
        status: "inactive",
        capital: 800000,
      });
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
