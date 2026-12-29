import {
  apiClient,
  deleteResult,
  idempotent,
  saveFailed,
  saveOutcome,
  unwrap,
} from "@/lib/api/client";
import type { DeleteResult, SaveResult } from "@/lib/api/client";
import { fetchAllPages, MAX_PAGE_SIZE } from "@/lib/api/pagination";
import { toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import type { ProjectId } from "@/lib/projects";
import type { JobTitle } from "./employeeJobs";
import {
  absenceErrorsFromApi,
  absenceFromApi,
  absenceToApi,
  resumeErrorsFromApi,
  resumeToApi,
} from "./employeeAbsences";
import type { Absence, AbsenceValues, ResumeValues } from "./employeeAbsences";
import {
  employeeCountsFromApi,
  employeeErrorsFromApi,
  employeeFromApi,
  employeeToApi,
  monthlySalaryFromApi,
  newEmployeeToApi,
  withdrawalErrorsFromApi,
  withdrawalFromApi,
  withdrawalToApi,
} from "./employees";
import type {
  Employee,
  EmployeeValues,
  MonthlySalary,
  Withdrawal,
  WithdrawalValues,
} from "./employees";
import { raiseErrorsFromApi, raiseToApi, refiningCostToApi } from "./employeePay";
import type { RaiseValues } from "./employeePay";

export async function getEmployees(project?: ProjectId): Promise<readonly Employee[]> {
  const employees = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/employees/", {
        params: {
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            ...(project === undefined ? {} : { project: Number(project) }),
          },
        },
      }),
    ),
  );

  return employees.map(employeeFromApi);
}

export async function getEmployeeCounts() {
  return employeeCountsFromApi(unwrap(await apiClient.GET("/api/v1/employees/summary/")));
}

export async function getEmployee(id: string): Promise<Employee | undefined> {
  if (!isRecordId(id)) {
    return undefined;
  }

  const result = await apiClient.GET("/api/v1/employees/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? undefined : employeeFromApi(unwrap(result));
}

export async function getWithdrawals(employee: string): Promise<readonly Withdrawal[]> {
  const withdrawals = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/employee-withdrawals/", {
        params: { query: { employee: Number(employee), page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return withdrawals.map(withdrawalFromApi);
}

export async function getNextMatricule(
  project: ProjectId,
  job: JobTitle,
  signal: AbortSignal,
): Promise<string | undefined> {
  if (!isRecordId(project)) {
    return undefined;
  }

  try {
    const { data } = await apiClient.GET("/api/v1/employees/next-matricule/", {
      params: { query: { project: Number(project), job_title: job } },
      signal,
    });

    return data?.matricule;
  } catch {
    return undefined;
  }
}

export async function createEmployee(
  project: ProjectId,
  values: EmployeeValues,
  startedAt: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof EmployeeValues>> {
  const { response, error } = await apiClient.POST("/api/v1/employees/", {
    params: idempotent(key),
    body: newEmployeeToApi(project, values, startedAt),
  });

  return saveOutcome(response, error, employeeErrorsFromApi);
}

export async function updateEmployee(
  id: string,
  values: EmployeeValues,
  startedAt: IsoTimestamp,
  /** A new amount for the salary in force, from the same date: given only when changed. */
  salary?: number,
): Promise<SaveResult<keyof EmployeeValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/employees/{id}/", {
    params: { path: { id: Number(id) } },
    body: {
      ...employeeToApi(values, startedAt),
      ...(salary === undefined ? {} : { monthly_salary: toMoneyDecimal(salary) }),
    },
  });

  return saveOutcome(response, error, employeeErrorsFromApi);
}

export async function deleteEmployee(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/employees/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function addRaise(
  employee: string,
  values: RaiseValues,
  key: string,
): Promise<SaveResult<keyof RaiseValues>> {
  const { response, error } = await apiClient.POST("/api/v1/employee-salaries/", {
    params: idempotent(key),
    body: raiseToApi(employee, values),
  });

  return saveOutcome(response, error, raiseErrorsFromApi);
}

export async function addRefiningCost(
  employee: string,
  values: RaiseValues,
  key: string,
): Promise<SaveResult<keyof RaiseValues>> {
  const { response, error } = await apiClient.POST("/api/v1/employee-refining-costs/", {
    params: idempotent(key),
    body: refiningCostToApi(employee, values),
  });

  return saveOutcome(response, error, raiseErrorsFromApi);
}

export async function addWithdrawal(
  employee: string,
  values: WithdrawalValues,
  at: IsoTimestamp,
  key: string,
): Promise<SaveResult<keyof WithdrawalValues>> {
  const { response, error } = await apiClient.POST("/api/v1/employee-withdrawals/", {
    params: idempotent(key),
    body: { ...withdrawalToApi(values, at), employee: Number(employee) },
  });

  return saveOutcome(response, error, withdrawalErrorsFromApi);
}

export async function updateWithdrawal(
  id: string,
  values: WithdrawalValues,
  at: IsoTimestamp,
): Promise<SaveResult<keyof WithdrawalValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/employee-withdrawals/{id}/", {
    params: { path: { id: Number(id) } },
    body: withdrawalToApi(values, at),
  });

  return saveOutcome(response, error, withdrawalErrorsFromApi);
}

export async function deleteWithdrawal(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/employee-withdrawals/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}

export async function getMonthlySalaries(employee: string): Promise<readonly MonthlySalary[]> {
  const salaries = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/employee-monthly-salaries/", {
        params: { query: { employee: Number(employee), page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return salaries.map(monthlySalaryFromApi);
}

export async function getAbsences(employee: string): Promise<readonly Absence[]> {
  const absences = await fetchAllPages(async (page) =>
    unwrap(
      await apiClient.GET("/api/v1/employee-absences/", {
        params: { query: { employee: Number(employee), page, page_size: MAX_PAGE_SIZE } },
      }),
    ),
  );

  return absences.map(absenceFromApi);
}

export async function addAbsence(
  employee: string,
  values: AbsenceValues,
  ongoing: boolean,
  key: string,
): Promise<SaveResult<keyof AbsenceValues>> {
  const { response, error } = await apiClient.POST("/api/v1/employee-absences/", {
    params: idempotent(key),
    body: { ...absenceToApi(values, ongoing), employee: Number(employee) },
  });

  return saveOutcome(response, error, absenceErrorsFromApi);
}

export async function updateAbsence(
  id: string,
  values: AbsenceValues,
  ongoing: boolean,
): Promise<SaveResult<keyof AbsenceValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/employee-absences/{id}/", {
    params: { path: { id: Number(id) } },
    body: absenceToApi(values, ongoing),
  });

  return saveOutcome(response, error, absenceErrorsFromApi);
}

export async function resumeAbsence(
  id: string,
  values: ResumeValues,
): Promise<SaveResult<keyof ResumeValues>> {
  const { response, error } = await apiClient.PATCH("/api/v1/employee-absences/{id}/", {
    params: { path: { id: Number(id) } },
    body: resumeToApi(values),
  });

  return saveOutcome(response, error, resumeErrorsFromApi);
}

export async function deleteAbsence(id: string): Promise<DeleteResult> {
  const { response, error } = await apiClient.DELETE("/api/v1/employee-absences/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return deleteResult(response, error);
}
