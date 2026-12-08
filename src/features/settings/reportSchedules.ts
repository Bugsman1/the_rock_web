import { z } from "zod";
import type { ApiSchema, BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import { requiredTime } from "@/lib/datetime";
import type { IsoTimestamp } from "@/lib/format";
import type { Locale } from "@/i18n/locales";
import { formatPhone, isValidPhone, phoneToApi } from "@/lib/phone";
import type { ProjectId } from "@/lib/projects";

const NAME_MAX_LENGTH = 100;

export const weekdays = [0, 1, 2, 3, 4, 5, 6] as const;

export type Weekday = (typeof weekdays)[number];

export type ReportSchedule = {
  id: string;
  name: string;
  phone: string;
  time: string;
  weekdays: readonly Weekday[];
  date: string | undefined;
  language: Locale;
  enabled: boolean;
  projects: readonly ProjectId[];
  projectNames: readonly string[];
  nextSendAt: IsoTimestamp | undefined;
};

export type ReportDelivery = {
  id: string;
  scheduleName: string;
  projectName: string;
  phone: string;
  dueAt: IsoTimestamp;
  byHand: boolean;
  sent: boolean;
  error: string;
};

export function reportScheduleFromApi(schedule: ApiSchema<"ReportSchedule">): ReportSchedule {
  return {
    id: String(schedule.id),
    name: schedule.name ?? "",
    phone: formatPhone(schedule.phone),
    time: schedule.send_time.slice(0, 5),
    weekdays: schedule.weekdays ?? [],
    date: schedule.send_date ?? undefined,
    language: schedule.language ?? "ar",
    enabled: schedule.is_enabled ?? true,
    projects: (schedule.projects ?? []).map(String),
    projectNames: schedule.project_names,
    nextSendAt: schedule.next_send_at ?? undefined,
  };
}

export function reportDeliveryFromApi(delivery: ApiSchema<"ReportDelivery">): ReportDelivery {
  return {
    id: String(delivery.id),
    scheduleName: delivery.schedule_name,
    projectName: delivery.project_name,
    phone: formatPhone(delivery.phone),
    dueAt: delivery.due_at,
    byHand: delivery.is_manual,
    sent: delivery.status === "sent",
    error: delivery.error,
  };
}

export function createReportScheduleSchema(messages: {
  required: string;
  phoneInvalid: string;
  timeInvalid: string;
}) {
  return z.object({
    name: z.string().trim().max(NAME_MAX_LENGTH),
    phone: z
      .string()
      .trim()
      .min(1, { message: messages.required, abort: true })
      .refine(isValidPhone, messages.phoneInvalid),
    time: requiredTime(messages),
    weekdays: z.array(z.string()),
    language: z.enum(["ar", "fr"]),
    enabled: z.boolean(),
    projects: z.array(z.string()),
  });
}

export type ReportScheduleValues = z.infer<ReturnType<typeof createReportScheduleSchema>>;

const reportScheduleFields: readonly (keyof ReportScheduleValues)[] = [
  "name",
  "phone",
  "time",
  "weekdays",
  "language",
  "enabled",
  "projects",
];

export function isReportScheduleField(value: string): value is keyof ReportScheduleValues {
  return reportScheduleFields.some((field) => field === value);
}

function isWeekday(value: number): value is Weekday {
  return weekdays.some((day) => day === value);
}

export function reportScheduleValues(
  schedule: ReportSchedule | undefined,
  language: Locale,
): ReportScheduleValues {
  return {
    name: schedule?.name ?? "",
    phone: schedule?.phone ?? "",
    time: schedule?.time ?? "",
    weekdays: (schedule?.weekdays ?? []).map(String),
    language: schedule?.language ?? language,
    enabled: schedule?.enabled ?? true,
    projects: [...(schedule?.projects ?? [])],
  };
}

export function reportScheduleToApi(values: ReportScheduleValues) {
  return {
    name: values.name,
    phone: phoneToApi(values.phone),
    send_time: values.time,
    weekdays: values.weekdays.map(Number).filter(isWeekday),
    language: values.language,
    is_enabled: values.enabled,
    projects: values.projects.map(Number),
  };
}

const apiFields: Readonly<Record<string, keyof ReportScheduleValues>> = {
  name: "name",
  phone: "phone",
  send_time: "time",
  weekdays: "weekdays",
  language: "language",
  is_enabled: "enabled",
  projects: "projects",
};

export function reportScheduleErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof ReportScheduleValues> {
  return Object.fromEntries(
    Object.entries(errors).flatMap(([field, message]) => {
      const formField = apiFields[field];

      return formField === undefined ? [] : [[formField, message]];
    }),
  );
}
