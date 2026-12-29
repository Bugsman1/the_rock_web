import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  API,
  apiEmployee,
  apiMonthlySalary,
  apiRefiner,
  apiWithdrawal,
  capture,
  cellsOf,
  common,
  money,
  openAt,
  openTab,
  rowsOf,
  serveEmployeeData,
  serveEmployeeRecords,
  serveEmployees,
  serveProjects,
  server,
  text,
  viewOnly,
} from "./employeesTesting";

serveEmployees();

function detail(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextSibling;
}

function serveSeven() {
  serveProjects([11]);
  serveEmployeeData(
    [apiEmployee(7)],
    [apiWithdrawal(4, { amount: "40000.00", notes: "Avance" }), apiWithdrawal(3)],
  );
}

describe("one employee", () => {
  it("shows what the backend worked out, the salaries and the withdrawals", async () => {
    serveSeven();
    openAt("/fr/employees/7");

    expect(await screen.findByRole("heading", { name: "Sidi Ahmed" })).toBeVisible();
    expect(detail(text.fields.startedOn)).toHaveTextContent("01/01/2026 08:00");
    expect(detail(text.fields.endedOn)).toHaveTextContent("—");
    expect(detail(text.fields.accruedUntil)).toHaveTextContent("28/10/2026");
    expect(detail(text.fields.earned)).toHaveTextContent(money(395860.29));
    expect(detail(text.fields.withdrawn)).toHaveTextContent(money(60000));
    expect(detail(text.fields.accumulated)).toHaveTextContent(money(335860.29));
    expect(detail(text.fields.debt)).toHaveTextContent(money(0));
    expect(screen.queryByText(text.fields.openingBalance, { selector: "dt" })).toBeNull();
    await openTab(text.tabs.salaries);
    expect(rowsOf(text.raises.title).map(cellsOf)).toEqual([
      ["01/01/2026", money(39999)],
      ["01/10/2026", money(40000)],
    ]);
    await openTab(text.tabs.withdrawals);
    expect(
      rowsOf(text.withdrawals.title)
        .slice(0, -1)
        .map((row) => cellsOf(row).slice(0, 4)),
    ).toEqual([
      ["15/09/2026 10:30", money(40000), "Avance", "admin"],
      ["15/09/2026 10:30", money(20000), "—", "admin"],
    ]);
  });

  it("shows the opening balance with the day it was given", async () => {
    serveProjects([11]);
    serveEmployeeData([
      apiEmployee(7, { opening_balance: "12000.00", opening_balance_date: "2026-12-10" }),
    ]);
    openAt("/fr/employees/7");

    expect(await screen.findByRole("heading", { name: "Sidi Ahmed" })).toBeVisible();
    expect(detail(text.fields.openingBalance)).toHaveTextContent(`${money(12000)} au 10/12/2026`);
  });

  it("shows the absent days, the debts left and the months the backend credited", async () => {
    serveProjects([11]);
    serveEmployeeData([
      apiEmployee(7, {
        absent_days: 4,
        remaining_salary_debt: "7000.00",
        remaining_other_debt: "2500.00",
      }),
    ]);
    serveEmployeeRecords({
      monthlySalaries: [
        apiMonthlySalary(2, { month_name: "octobre 2026", credited_on: "2026-10-31" }),
        apiMonthlySalary(1),
      ],
    });
    openAt("/fr/employees/7");

    expect(await screen.findByRole("heading", { name: "Sidi Ahmed" })).toBeVisible();
    expect(detail(text.fields.absentDays)).toHaveTextContent("4");
    expect(detail(text.fields.salaryDebtLeft)).toHaveTextContent(money(7000));
    expect(detail(text.fields.otherDebtLeft)).toHaveTextContent(money(2500));
    await openTab(text.tabs.salaries);
    expect(rowsOf(text.monthlySalaries.title).map(cellsOf)).toEqual([
      ["octobre 2026", "31/10/2026", money(40000)],
      ["septembre 2026", "30/09/2026", money(40000)],
    ]);
  });

  it("raises the salary from a date, and shows the backend's refusal on the date", async () => {
    serveSeven();
    const sent = capture(
      "post",
      "/employee-salaries/",
      HttpResponse.json({ effective_from: ["Après la date d'embauche."] }, { status: 400 }),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/7?raise=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.raises.newTitle }));
    expect(drawer.getByText(money(40000))).toBeVisible();
    await user.type(drawer.getByLabelText(text.raises.newSalary), "45000");
    await user.type(drawer.getByLabelText(text.raises.from), "01/01/2026");
    await user.click(drawer.getByRole("button", { name: text.raises.create }));

    expect(await drawer.findByText("Après la date d'embauche.")).toBeVisible();
    expect(sent).toEqual([{ employee: 7, monthly_salary: "45000", effective_from: "2026-01-01" }]);
  });

  it("changes the salary in force only once confirmed", async () => {
    serveSeven();
    const sent = capture("patch", "/employees/7/");
    const user = userEvent.setup();
    openAt("/fr/employees/7?edit=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    const salary = drawer.getByLabelText(text.fields.monthlySalary, { exact: false });
    expect(salary).toHaveValue(40000);
    await user.clear(salary);
    await user.type(salary, "45000");
    await user.click(drawer.getByRole("button", { name: text.form.save }));

    const question = await drawer.findByRole("alertdialog", { name: text.form.salaryQuestion });
    expect(sent).toEqual([]);
    await user.click(within(question).getByRole("button", { name: text.form.salaryConfirm }));

    await waitFor(() =>
      expect(sent).toEqual([expect.objectContaining({ monthly_salary: "45000" })]),
    );
  });

  it("leaves the salary out when it was not changed", async () => {
    serveSeven();
    const sent = capture("patch", "/employees/7/");
    const user = userEvent.setup();
    openAt("/fr/employees/7?edit=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    await user.click(drawer.getByRole("button", { name: text.form.save }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).not.toHaveProperty("monthly_salary");
  });

  it("offers a gold refiner no salary field", async () => {
    serveProjects([11]);
    serveEmployeeData([apiRefiner(9)]);
    openAt("/fr/employees/9?edit=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.form.editTitle }));
    expect(drawer.queryByLabelText(text.fields.monthlySalary, { exact: false })).toBeNull();
  });

  it("records a withdrawal on a date, after refusing an amount of zero", async () => {
    serveSeven();
    const sent = capture("post", "/employee-withdrawals/");
    const user = userEvent.setup();
    openAt("/fr/employees/7?withdraw=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.withdrawals.newTitle }));
    const amount = drawer.getByLabelText(text.fields.amount);
    await user.type(amount, "0");
    await user.click(drawer.getByRole("button", { name: text.withdrawals.create }));
    expect(await drawer.findByText(text.errors.amountInvalid)).toBeVisible();

    await user.clear(amount);
    await user.type(amount, "60000");
    await user.clear(drawer.getByLabelText(text.fields.date));
    await user.type(drawer.getByLabelText(text.fields.date), "20/10/2026");
    await user.clear(drawer.getByLabelText(text.fields.time));
    await user.type(drawer.getByLabelText(text.fields.time), "11:15");
    await user.type(drawer.getByLabelText(text.fields.note), "Avance");
    await user.click(drawer.getByRole("button", { name: text.withdrawals.create }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      {
        employee: 7,
        amount: "60000",
        withdrawal_date: "2026-10-20T11:15:00.000Z",
        notes: "Avance",
      },
    ]);
  });

  it("changes a withdrawal from its row, filled with what was recorded", async () => {
    serveSeven();
    const sent = capture("patch", "/employee-withdrawals/3/");
    const user = userEvent.setup();
    openAt("/fr/employees/7");

    await screen.findByText(text.withdrawals.title);
    const second = rowsOf(text.withdrawals.title)[1];
    await user.click(
      within(second ?? document.body).getByRole("link", { name: /^Modifier le retrait/ }),
    );

    const drawer = within(await screen.findByRole("dialog", { name: text.withdrawals.editTitle }));
    const amount = drawer.getByLabelText(text.fields.amount);
    expect(amount).toHaveValue(20000);
    expect(drawer.getByLabelText(text.fields.time)).toHaveValue("10:30");
    await user.clear(amount);
    await user.type(amount, "25000");
    await user.click(drawer.getByRole("button", { name: text.form.save }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      { amount: "25000", withdrawal_date: "2026-09-15T10:30:00.000Z", notes: "" },
    ]);
  });

  it("deletes the employee after confirming and goes back to the project", async () => {
    serveSeven();
    server.use(http.delete(`${API}/employees/7/`, () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    const router = openAt("/fr/employees/7");

    await user.click(await screen.findByRole("link", { name: text.delete }));
    const drawer = within(await screen.findByRole("dialog", { name: text.remove.title }));
    await user.click(drawer.getByRole("button", { name: common.remove.confirm }));

    await screen.findByRole("heading", { name: text.listTitle });
    expect(router.state.location.pathname).toBe("/fr/employees/projects/11");
  });

  it("deletes a withdrawal only after confirming", async () => {
    serveSeven();
    let deleted = false;
    server.use(
      http.delete(`${API}/employee-withdrawals/3/`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/7?deleteWithdrawal=3");

    const drawer = within(
      await screen.findByRole("dialog", { name: text.withdrawals.removeTitle }),
    );
    expect(deleted).toBe(false);
    await user.click(drawer.getByRole("button", { name: common.remove.confirm }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(deleted).toBe(true);
  });

  it("shows a gold refiner's cost per gram, refined gold and cost history, and their days off", async () => {
    serveProjects([11]);
    serveEmployeeData([apiRefiner(9)]);
    openAt("/fr/employees/9");

    expect(await screen.findByRole("heading", { name: "Brahim" })).toBeVisible();
    expect(detail(text.fields.costPerGram)).toHaveTextContent(money(40));
    expect(detail(text.fields.refinedGold)).toHaveTextContent("12,5 g");
    expect(screen.queryByText(text.fields.monthlySalary, { selector: "dt" })).toBeNull();
    expect(detail(text.fields.absentDays)).toHaveTextContent("0");
    expect(screen.getByRole("link", { name: text.absences.new })).toBeVisible();
    expect(screen.getByRole("link", { name: text.suspension.suspend })).toBeVisible();
    expect(screen.getByRole("tab", { name: text.tabs.deductions })).toBeVisible();
    expect(screen.queryByRole("tab", { name: text.tabs.salaries })).toBeNull();
    await openTab(text.tabs.refiningCosts);
    expect(rowsOf(text.refiningCosts.title).map(cellsOf)).toEqual([
      ["01/01/2026", money(35)],
      ["01/10/2026", money(40)],
    ]);
  });

  it("changes a gold refiner's cost per gram from a date", async () => {
    serveProjects([11]);
    serveEmployeeData([apiRefiner(9)]);
    const sent = capture(
      "post",
      "/employee-refining-costs/",
      HttpResponse.json({}, { status: 201 }),
    );
    const user = userEvent.setup();
    openAt("/fr/employees/9?raise=1");

    const drawer = within(await screen.findByRole("dialog", { name: text.refiningCosts.newTitle }));
    expect(drawer.getByText(text.refiningCosts.current).nextSibling).toHaveTextContent(money(40));
    await user.click(drawer.getByRole("button", { name: text.refiningCosts.create }));
    expect(drawer.getByText(text.errors.costInvalid)).toBeVisible();

    await user.type(drawer.getByLabelText(text.refiningCosts.newCost), "45");
    await user.type(drawer.getByLabelText(text.raises.from), "01/11/2026");
    await user.click(drawer.getByRole("button", { name: text.refiningCosts.create }));

    await waitFor(() =>
      expect(sent).toEqual([{ employee: 9, cost_per_gram: "45", effective_from: "2026-11-01" }]),
    );
  });

  it("offers no withdrawal, raise, edit or delete to a role that can only view", async () => {
    serveSeven();
    openAt("/fr/employees/7?raise=1", viewOnly);

    await screen.findByRole("heading", { name: "Sidi Ahmed" });
    expect(screen.queryByRole("link", { name: text.withdrawals.new })).toBeNull();
    expect(screen.queryByRole("link", { name: text.raises.new })).toBeNull();
    expect(screen.queryByRole("link", { name: text.edit })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Supprimer/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
