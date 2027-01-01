import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "./api/client";
import { fromDecimal, toMoneyDecimal } from "./format";
import { formatPhone, isValidPhone, phoneToApi } from "./phone";

export const activityStatuses = ["active", "maintenance", "inactive"] as const;

type ActivityStatus = (typeof activityStatuses)[number];

export type ProjectId = string;

export type Project = {
  id: ProjectId;
  name: string;
  status: ActivityStatus;
  capital: number;
  phones: readonly string[];
  /** Its bags are unloaded into the East or the West Park. */
  hasUnloadingParks?: boolean;
};

export type Grinder = {
  id: string;
  project: ProjectId;
  number: number;
  status: ActivityStatus;
};

const RECORD_ID = /^\d+$/;

export function isRecordId(value: string): boolean {
  return RECORD_ID.test(value);
}

export function isInService(item: { status: ActivityStatus }): boolean {
  return item.status !== "inactive";
}

export function findProject(projects: readonly Project[], id: ProjectId): Project | undefined {
  return projects.find((project) => project.id === id);
}

export function rowOfProject<Row extends { project: ProjectId }>(
  rows: readonly Row[],
  project: ProjectId,
): Row | undefined {
  return rows.find((row) => row.project === project);
}

export function grindersOfProject(
  grinders: readonly Grinder[],
  project: ProjectId,
): readonly Grinder[] {
  return grinders
    .filter((grinder) => grinder.project === project)
    .sort((a, b) => a.number - b.number);
}

const PROJECT_NAME_MAX_LENGTH = 100;

export const GRINDER_NUMBER_MAX = 9999;

export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

export const PROJECT_PHONES_MAX = 3;

export function projectPhoneSlots(phones: readonly string[]): string[] {
  return Array.from({ length: PROJECT_PHONES_MAX }, (_, index) => phones[index] ?? "");
}

export function createProjectSchema(
  messages: {
    required: string;
    capitalInvalid: string;
    logoTooLarge: string;
    phoneInvalid: string;
  },
  logoRequired: boolean,
) {
  return z.object({
    name: z.string().trim().min(1, messages.required).max(PROJECT_NAME_MAX_LENGTH),
    status: z.enum(activityStatuses),
    capital: z.number({ error: messages.capitalInvalid }).min(0, messages.capitalInvalid),
    logo: z
      .instanceof(FileList)
      .optional()
      .refine((files) => !logoRequired || (files?.length ?? 0) > 0, messages.required)
      .refine((files) => (files?.item(0)?.size ?? 0) <= LOGO_MAX_BYTES, messages.logoTooLarge),
    phones: z
      .array(
        z
          .string()
          .trim()
          .refine((phone) => phone === "" || isValidPhone(phone), messages.phoneInvalid),
      )
      .max(PROJECT_PHONES_MAX),
  });
}

export type ProjectValues = z.infer<ReturnType<typeof createProjectSchema>>;

export function createGrinderSchema(messages: { numberInvalid: string }) {
  return z.object({
    number: z
      .number({ error: messages.numberInvalid })
      .int(messages.numberInvalid)
      .min(1, messages.numberInvalid)
      .max(GRINDER_NUMBER_MAX, messages.numberInvalid),
    status: z.enum(activityStatuses),
  });
}

export type GrinderValues = z.infer<ReturnType<typeof createGrinderSchema>>;

export const NEW_GRINDERS_MAX = 100;

export function createNewGrindersSchema(messages: {
  numberInvalid: string;
  countInvalid: string;
  beyondMax: string;
}) {
  return z
    .object({
      from: z
        .number({ error: messages.numberInvalid })
        .int(messages.numberInvalid)
        .min(1, messages.numberInvalid)
        .max(GRINDER_NUMBER_MAX, messages.numberInvalid),
      count: z
        .number({ error: messages.countInvalid })
        .int(messages.countInvalid)
        .min(1, messages.countInvalid)
        .max(NEW_GRINDERS_MAX, messages.countInvalid),
      status: z.enum(activityStatuses),
    })
    .refine((values) => values.from + values.count - 1 <= GRINDER_NUMBER_MAX, {
      path: ["count"],
      message: messages.beyondMax,
    });
}

export type NewGrindersValues = z.infer<ReturnType<typeof createNewGrindersSchema>>;

export function newGrinderNumbers({ from, count }: { from: number; count: number }): number[] {
  return Array.from({ length: count }, (_, index) => from + index);
}

type ApiProject = ApiSchema<"Project">;
type ApiGrinder = ApiSchema<"Grinder">;

const projectFields: readonly (keyof ProjectValues)[] = [
  "name",
  "status",
  "capital",
  "logo",
  "phones",
];

const grinderFields: readonly (keyof GrinderValues)[] = ["number", "status"];

const newGrindersFields: readonly (keyof NewGrindersValues)[] = ["from", "count", "status"];

export function isProjectField(value: string): value is keyof ProjectValues {
  return projectFields.some((field) => field === value);
}

export function isGrinderField(value: string): value is keyof GrinderValues {
  return grinderFields.some((field) => field === value);
}

export function isNewGrindersField(value: string): value is keyof NewGrindersValues {
  return newGrindersFields.some((field) => field === value);
}

export function projectFromApi(project: ApiProject): Project {
  return {
    id: String(project.id),
    name: project.name,
    status: project.status ?? "active",
    capital: fromDecimal(project.capital),
    phones: (project.phones ?? []).map(formatPhone),
    hasUnloadingParks: project.has_unloading_parks ?? false,
  };
}

export function projectToApi({ name, status, capital, phones }: ProjectValues) {
  return {
    name: name.trim(),
    status,
    capital: toMoneyDecimal(capital),
    phones: phones
      .map((phone) => phone.trim())
      .filter((phone) => phone !== "")
      .map(phoneToApi),
  };
}

export function hasNewLogo(values: ProjectValues): boolean {
  return (values.logo?.length ?? 0) > 0;
}

export function projectFormData(values: ProjectValues): FormData {
  const form = new FormData();
  const logo = values.logo?.item(0);
  const { phones, ...fields } = projectToApi(values);

  for (const [field, value] of Object.entries(fields)) {
    form.append(field, value);
  }

  for (const phone of phones) {
    form.append("phones", phone);
  }

  if (logo !== null && logo !== undefined) {
    form.append("logo", logo);
  }

  return form;
}

export function projectErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof ProjectValues> {
  return {
    ...(errors.name === undefined ? {} : { name: errors.name }),
    ...(errors.status === undefined ? {} : { status: errors.status }),
    ...(errors.capital === undefined ? {} : { capital: errors.capital }),
    ...(errors.logo === undefined ? {} : { logo: errors.logo }),
    ...(errors.phones === undefined ? {} : { phones: errors.phones }),
  };
}

const GRINDER_CODE = /^P(\d+)-(\d+)$/;

function grinderCode(project: ProjectId, number: number): string {
  return `P${project}-${number}`;
}

export function parseGrinderCode(code: string): { project: ProjectId; number: number } | undefined {
  const [, project, number] = GRINDER_CODE.exec(code) ?? [];

  return project === undefined || number === undefined
    ? undefined
    : { project, number: Number(number) };
}

export function grinderFromApi(grinder: ApiGrinder): readonly Grinder[] {
  const parsed = parseGrinderCode(grinder.code);

  return parsed?.project === String(grinder.project)
    ? [
        {
          id: String(grinder.id),
          project: parsed.project,
          number: parsed.number,
          status: grinder.status ?? "active",
        },
      ]
    : [];
}

export function grinderToApi({ number, status }: GrinderValues, project: ProjectId) {
  return {
    project: Number(project),
    code: grinderCode(project, number),
    status,
  };
}

export function newGrindersToApi(values: NewGrindersValues, project: ProjectId) {
  return {
    project: Number(project),
    grinders: newGrinderNumbers(values).map((number) => ({
      code: grinderCode(project, number),
      status: values.status,
    })),
  };
}

const bulkItemErrorsSchema = z.object({
  grinders: z.array(z.object({ code: z.array(z.string()).optional() })),
});

export function refusedGrinderNumbers(body: unknown, values: NewGrindersValues): number[] {
  const parsed = bulkItemErrorsSchema.safeParse(body);
  const numbers = newGrinderNumbers(values);

  return parsed.success
    ? parsed.data.grinders.flatMap((item, index) =>
        item.code === undefined ? [] : (numbers[index] ?? []),
      )
    : [];
}

export function newGrindersErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof NewGrindersValues> {
  return errors.grinders === undefined ? {} : { from: errors.grinders };
}

export function grinderErrorsFromApi(errors: BackendFieldErrors): FieldErrors<keyof GrinderValues> {
  return {
    ...(errors.code === undefined ? {} : { number: errors.code }),
    ...(errors.status === undefined ? {} : { status: errors.status }),
  };
}
