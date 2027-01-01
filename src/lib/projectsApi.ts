import { apiClient, notFound, saveFailed, saveOutcome, unwrap } from "./api/client";
import type { SaveResult } from "./api/client";
import { MAX_PAGE_SIZE } from "./api/pagination";
import {
  grinderErrorsFromApi,
  grinderFromApi,
  grinderToApi,
  hasNewLogo,
  isRecordId,
  newGrinderNumbers,
  newGrindersErrorsFromApi,
  newGrindersToApi,
  projectErrorsFromApi,
  projectFormData,
  projectFromApi,
  projectToApi,
  refusedGrinderNumbers,
} from "./projects";
import type {
  Grinder,
  GrinderValues,
  NewGrindersValues,
  Project,
  ProjectId,
  ProjectValues,
} from "./projects";

export async function getProjects(signal?: AbortSignal): Promise<readonly Project[]> {
  const result = await apiClient.GET("/api/v1/projects/", {
    params: { query: { ordering: "name", page_size: MAX_PAGE_SIZE } },
    signal,
  });

  return unwrap(result).results.map(projectFromApi);
}

export async function requireProject(id: string): Promise<Project> {
  if (!isRecordId(id)) {
    notFound();
  }

  const result = await apiClient.GET("/api/v1/projects/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return result.response.status === 404 ? notFound() : projectFromApi(unwrap(result));
}

/** Undefined when it cannot be read: no such project, or a role that may not list projects. */
export async function getProjectName(id: ProjectId): Promise<string | undefined> {
  const { data } = await apiClient.GET("/api/v1/projects/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return data?.name;
}

export async function getGrinders(project?: ProjectId): Promise<readonly Grinder[]> {
  const result = await apiClient.GET("/api/v1/grinders/", {
    params: {
      query: {
        page_size: MAX_PAGE_SIZE,
        ...(project === undefined ? {} : { project: Number(project) }),
      },
    },
  });

  return unwrap(result).results.flatMap(grinderFromApi);
}

export async function createProject(
  values: ProjectValues,
): Promise<SaveResult<keyof ProjectValues>> {
  const { response, error } = await apiClient.POST("/api/v1/projects/", {
    body: projectToApi(values),
    bodySerializer: () => projectFormData(values),
  });

  return saveOutcome(response, error, projectErrorsFromApi);
}

export async function updateProject(
  id: ProjectId,
  values: ProjectValues,
): Promise<SaveResult<keyof ProjectValues>> {
  if (!isRecordId(id)) {
    return saveFailed;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/projects/{id}/", {
    params: { path: { id: Number(id) } },
    body: projectToApi(values),
    ...(hasNewLogo(values) ? { bodySerializer: () => projectFormData(values) } : {}),
  });

  return saveOutcome(response, error, projectErrorsFromApi);
}

export async function setUnloadingParks(id: ProjectId, on: boolean): Promise<boolean> {
  if (!isRecordId(id)) {
    return false;
  }

  const { response } = await apiClient.PATCH("/api/v1/projects/{id}/", {
    params: { path: { id: Number(id) } },
    body: { has_unloading_parks: on },
  });

  return response.ok;
}

export async function deleteProject(id: ProjectId): Promise<boolean> {
  if (!isRecordId(id)) {
    return false;
  }

  const { response } = await apiClient.DELETE("/api/v1/projects/{id}/", {
    params: { path: { id: Number(id) } },
  });

  return response.ok;
}

type SaveGrinderResult = SaveResult<keyof GrinderValues>;

async function numberTakenError(
  project: ProjectId,
  values: GrinderValues,
  numberTaken: string,
  exceptId?: string,
): Promise<SaveGrinderResult | undefined> {
  const taken = (await getGrinders(project)).some(
    (grinder) => grinder.number === values.number && grinder.id !== exceptId,
  );

  return taken ? { ok: false, fieldErrors: { number: numberTaken }, failed: false } : undefined;
}

type SaveNewGrindersResult = SaveResult<keyof NewGrindersValues>;

function numbersTakenResult(
  numbers: readonly number[],
  numbersTaken: (numbers: readonly number[]) => string,
): SaveNewGrindersResult | undefined {
  return numbers.length === 0
    ? undefined
    : { ok: false, fieldErrors: { from: numbersTaken(numbers) }, failed: false };
}

export async function createGrinders(
  project: ProjectId,
  values: NewGrindersValues,
  numbersTaken: (numbers: readonly number[]) => string,
): Promise<SaveNewGrindersResult> {
  if (!isRecordId(project)) {
    return saveFailed;
  }

  const existing = new Set((await getGrinders(project)).map((grinder) => grinder.number));
  const taken = numbersTakenResult(
    newGrinderNumbers(values).filter((number) => existing.has(number)),
    numbersTaken,
  );

  if (taken !== undefined) {
    return taken;
  }

  const { response, error } = await apiClient.POST("/api/v1/grinders/bulk/", {
    body: newGrindersToApi(values, project),
  });
  const refused =
    response.status === 400
      ? numbersTakenResult(refusedGrinderNumbers(error, values), numbersTaken)
      : undefined;

  return refused ?? saveOutcome(response, error, newGrindersErrorsFromApi);
}

export async function updateGrinder(
  project: ProjectId,
  id: string,
  values: GrinderValues,
  numberTaken: string,
): Promise<SaveGrinderResult> {
  if (!isRecordId(project) || !isRecordId(id)) {
    return saveFailed;
  }

  const taken = await numberTakenError(project, values, numberTaken, id);

  if (taken !== undefined) {
    return taken;
  }

  const { response, error } = await apiClient.PATCH("/api/v1/grinders/{id}/", {
    params: { path: { id: Number(id) } },
    body: grinderToApi(values, project),
  });

  return saveOutcome(response, error, grinderErrorsFromApi);
}
