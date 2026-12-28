import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  API,
  apiEmployee,
  apiRefiner,
  cellsOf,
  common,
  money,
  openAt,
  serveEmployeeData,
  serveEmployees,
  serveProjects,
  server,
  text,
  viewOnly,
} from "./employeesTesting";

serveEmployees();

function rowOf(matricule: string) {
  const row = screen.getByRole("cell", { name: matricule }).closest("tr");

  if (row === null) {
    throw new Error(`no row ${matricule}`);
  }

  return row;
}

const owing = apiEmployee(8, {
  full_name: "Mariem",
  job_title: "MOU",
  job_title_name: "Ouvriers des moulins",
  phone: "+22246109325",
  balance: "-6000.00",
  debt: "6000.00",
});

describe("employees overview", () => {
  it("shows each project with only the backend's number of employees", async () => {
    serveProjects([11, 12]);
    server.use(
      http.get(`${API}/employees/summary/`, () =>
        HttpResponse.json([
          { project: 11, project_name: "Projet 11", employees: 2 },
          { project: 12, project_name: "Projet 12", employees: 1 },
        ]),
      ),
    );
    openAt("/fr/employees");

    const card = (await screen.findByRole("heading", { name: "Projet Projet 11" })).closest(
      "section",
    );

    if (card === null) {
      throw new Error("card missing");
    }

    expect(within(card).getByText(text.employeeCount).nextSibling).toHaveTextContent("2");
  });

  it("answers not found for a project the user cannot see", async () => {
    serveProjects([11]);
    openAt("/fr/employees/projects/12");

    expect(await screen.findByText(/404/)).toBeVisible();
  });

  it("goes straight to the only project in service", async () => {
    serveProjects([11]);
    serveEmployeeData([]);
    const router = openAt("/fr/employees");

    expect(await screen.findByText(text.empty)).toBeVisible();
    expect(router.state.location.pathname).toBe("/fr/employees/projects/11");
    expect(screen.queryByRole("link", { name: common.back })).toBeNull();
  });
});

describe("a project's employees", () => {
  it("lists every employee with what is owed, a debt in red with a minus", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7), owing]);
    openAt("/fr/employees/projects/11");

    await screen.findByRole("cell", { name: "EMP-8" });
    expect(cellsOf(rowOf("EMP-8")).slice(0, 7)).toEqual([
      "EMP-8",
      "Mariem",
      text.jobTitles.MOU,
      "+222 46 10 93 25",
      money(40000),
      "01/01/2026",
      money(-6000),
    ]);
    expect(within(rowOf("EMP-8")).getByText(money(-6000))).toHaveClass("text-danger-700");
    expect(within(rowOf("EMP-7")).getByRole("link", { name: "EMP-7" })).toHaveAttribute(
      "href",
      "/fr/employees/7",
    );
  });

  it("narrows the list to one job title, counting each", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7), owing]);
    const user = userEvent.setup();
    openAt("/fr/employees/projects/11");

    await screen.findByRole("cell", { name: "EMP-8" });
    const job = screen.getByLabelText(text.fields.job);
    await user.selectOptions(job, `${text.jobTitles.MOU} (1)`);

    expect(screen.getByRole("cell", { name: "EMP-8" })).toBeVisible();
    expect(screen.queryByRole("cell", { name: "EMP-7" })).toBeNull();
    expect(screen.getByRole("option", { name: `${text.allJobs} (2)` })).toBeInTheDocument();
  });

  it("finds an employee by the name of their job title", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7), owing]);
    const user = userEvent.setup();
    openAt("/fr/employees/projects/11");

    await user.type(await screen.findByRole("searchbox"), "moulin");

    expect(screen.getByRole("cell", { name: "EMP-8" })).toBeVisible();
    expect(screen.queryByRole("cell", { name: "EMP-7" })).toBeNull();
  });

  it("adds an employee with a job title from the list and an opening balance, after refusing an incomplete form", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([]);
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/employees/`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(apiEmployee(10), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/projects/11?new=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.click(drawer.getByRole("button", { name: text.form.create }));
    expect(drawer.getAllByText(common.validation.required).length).toBeGreaterThan(0);
    expect(drawer.getByText(text.errors.salaryInvalid)).toBeVisible();

    const matricule = () => drawer.getByText(text.fields.matricule).nextElementSibling;
    expect(matricule()).toHaveTextContent("—");
    await user.type(drawer.getByLabelText(text.fields.name), "Mariem");
    await user.selectOptions(drawer.getByLabelText(text.fields.job), text.jobTitles.MOU);
    await waitFor(() => expect(matricule()).toHaveTextContent("MOU-003"));
    await user.type(drawer.getByLabelText(text.fields.phone), "36520714");
    await user.type(drawer.getByLabelText(text.fields.monthlySalary), "18000");
    await user.type(drawer.getByLabelText(text.fields.openingBalance), "-5");
    await user.tab();
    expect(drawer.getByText(text.errors.openingBalanceInvalid)).toBeVisible();
    await user.clear(drawer.getByLabelText(text.fields.openingBalance));
    await user.type(drawer.getByLabelText(text.fields.openingBalance), "12000");
    await user.type(drawer.getByLabelText(text.fields.startedOn), "01/10/2026");
    await user.type(drawer.getByLabelText(text.fields.startTime), "08:30");
    await user.type(drawer.getByLabelText(text.fields.endedOn), "30/09/2026");
    await user.click(drawer.getByRole("button", { name: text.form.create }));
    expect(await drawer.findByText(text.errors.endBeforeStart)).toBeVisible();

    await user.clear(drawer.getByLabelText(text.fields.endedOn));
    await user.click(drawer.getByRole("button", { name: text.form.create }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      expect.objectContaining({
        job_title: "MOU",
        monthly_salary: "18000",
        opening_balance: "12000",
        start_date: "2026-10-01T08:30:00.000Z",
        end_date: null,
      }),
    ]);
  });

  it("asks a gold refiner's cost per gram instead of a monthly salary", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([]);
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/employees/`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(apiEmployee(10), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/projects/11?new=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.newTitle }));
    await user.type(drawer.getByLabelText(text.fields.name), "Brahim");
    await user.selectOptions(drawer.getByLabelText(text.fields.job), text.jobTitles.SAF);
    expect(drawer.queryByLabelText(text.fields.monthlySalary)).toBeNull();
    await user.type(drawer.getByLabelText(text.fields.phone), "36520714");
    await user.type(drawer.getByLabelText(text.fields.startedOn), "01/10/2026");
    await user.type(drawer.getByLabelText(text.fields.startTime), "08:30");
    await user.click(drawer.getByRole("button", { name: text.form.create }));
    expect(await drawer.findByText(text.errors.costInvalid)).toBeVisible();

    await user.type(drawer.getByLabelText(text.fields.costPerGram), "40");
    await user.click(drawer.getByRole("button", { name: text.form.create }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      expect.objectContaining({ job_title: "SAF", refining_cost_per_gram: "40" }),
    ]);
    expect(sent[0]).not.toHaveProperty("monthly_salary");
  });

  it("keeps a gold refiner a gold refiner when changing them", async () => {
    serveProjects([11]);
    serveEmployeeData([apiRefiner(9, { project: 11 })]);
    openAt("/fr/employees/projects/11?edit=9");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    const jobs = within(drawer.getByLabelText(text.fields.job))
      .getAllByRole("option")
      .map((option) => option.textContent);

    expect(jobs).toEqual([text.jobTitles.SAF]);
    expect(drawer.getByText(text.fields.costPerGram).nextSibling).toHaveTextContent(money(40));
  });

  it("keeps a suspended employee in the list, marked suspended", async () => {
    serveProjects([11]);
    serveEmployeeData([apiEmployee(7), apiEmployee(8, { suspended_since: "2026-10-05" })]);
    openAt("/fr/employees/projects/11");

    await screen.findByRole("cell", { name: "EMP-8" });
    expect(within(rowOf("EMP-8")).getByText(text.suspension.suspended)).toBeVisible();
    expect(within(rowOf("EMP-7")).queryByText(text.suspension.suspended)).toBeNull();
  });

  it("shows a gold refiner's pay per gram in the list", async () => {
    serveProjects([11]);
    serveEmployeeData([apiRefiner(9, { project: 11 })]);
    openAt("/fr/employees/projects/11");

    expect(await screen.findByText(text.perGram.replace("{amount}", money(40)))).toBeVisible();
  });

  it("shows the salary and matricule read-only when changing an employee", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7)]);
    openAt("/fr/employees/projects/11?edit=7");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    expect(drawer.getByText(money(40000))).toBeVisible();
    expect(drawer.queryByRole("spinbutton", { name: text.fields.monthlySalary })).toBeNull();
    expect(drawer.getByText("EMP-7")).toBeVisible();
    expect(drawer.getByLabelText(text.fields.job)).toHaveValue("CHF");
    expect(drawer.getByLabelText(text.fields.startedOn)).toHaveValue("01/01/2026");
    expect(drawer.getByLabelText(text.fields.startTime)).toHaveValue("08:00");
  });

  it("deletes an employee only after confirming, and shows why the backend refused", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7)]);
    server.use(
      http.delete(`${API}/employees/7/`, () =>
        HttpResponse.json(["Cet employé a des retraits."], { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/projects/11");

    await screen.findByRole("cell", { name: "EMP-7" });
    await user.click(within(rowOf("EMP-7")).getByRole("link", { name: "Supprimer Sidi Ahmed" }));

    const drawer = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(drawer.getByRole("button", { name: common.remove.confirm }));

    expect(await drawer.findByText("Cet employé a des retraits.")).toBeVisible();
  });

  it("offers no add, edit or delete to a role that can only view", async () => {
    serveProjects([11, 12]);
    serveEmployeeData([apiEmployee(7)]);
    openAt("/fr/employees/projects/11?new=1", viewOnly);

    await screen.findByRole("cell", { name: "EMP-7" });
    expect(screen.queryByRole("link", { name: text.new })).toBeNull();
    expect(screen.queryByRole("link", { name: "Modifier Sidi Ahmed" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Supprimer Sidi Ahmed" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
