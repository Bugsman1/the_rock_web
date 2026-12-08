import { describe, expect, it } from "vitest";
import type { ApiSchema } from "@/lib/api/client";
import {
  createReportScheduleSchema,
  reportDeliveryFromApi,
  reportScheduleErrorsFromApi,
  reportScheduleFromApi,
  reportScheduleToApi,
  reportScheduleValues,
} from "./reportSchedules";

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
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
};

const messages = { required: "required", phoneInvalid: "phone", timeInvalid: "time" };

describe("report schedules", () => {
  it("reads a schedule: its phone shown in pairs, its time without seconds", () => {
    expect(reportScheduleFromApi(apiSchedule)).toEqual({
      id: "4",
      name: "Directeur",
      phone: "+222 22 41 18 30",
      time: "20:30",
      weekdays: [0, 4],
      date: undefined,
      language: "fr",
      enabled: true,
      projects: ["3"],
      projectNames: ["Zouérat 1"],
      nextSendAt: "2026-12-10T20:30:00Z",
    });
    expect(
      reportScheduleFromApi({ ...apiSchedule, weekdays: [], projects: [], next_send_at: null }),
    ).toMatchObject({ weekdays: [], projects: [], nextSendAt: undefined });
    expect(
      reportScheduleFromApi({ ...apiSchedule, weekdays: [], send_date: "2026-12-31" }).date,
    ).toBe("2026-12-31");
  });

  it("reads a send, sent or failed", () => {
    expect(
      reportDeliveryFromApi({
        id: 9,
        schedule: 4,
        schedule_name: "Directeur",
        project: 3,
        project_name: "Zouérat 1",
        phone: "+22222411830",
        due_at: "2026-12-08T20:30:00Z",
        is_manual: true,
        status: "failed",
        attempts: 1,
        error: "Numéro inconnu",
        sent_at: null,
      }),
    ).toEqual({
      id: "9",
      scheduleName: "Directeur",
      projectName: "Zouérat 1",
      phone: "+222 22 41 18 30",
      dueAt: "2026-12-08T20:30:00Z",
      byHand: true,
      sent: false,
      error: "Numéro inconnu",
    });
  });

  it("starts a new schedule every day, for every project, in the user's language", () => {
    expect(reportScheduleValues(undefined, "ar")).toEqual({
      name: "",
      phone: "",
      time: "",
      weekdays: [],
      language: "ar",
      enabled: true,
      projects: [],
    });
    expect(reportScheduleValues(reportScheduleFromApi(apiSchedule), "ar")).toMatchObject({
      weekdays: ["0", "4"],
      language: "fr",
      projects: ["3"],
    });
  });

  it("needs a valid phone and time", () => {
    const schema = createReportScheduleSchema(messages);
    const values = reportScheduleValues(undefined, "fr");

    const empty = schema.safeParse(values);
    expect(empty.success ? [] : empty.error.issues.map((issue) => issue.message)).toEqual([
      "required",
      "required",
    ]);

    const wrong = schema.safeParse({ ...values, phone: "123", time: "25:00" });
    expect(wrong.success ? [] : wrong.error.issues.map((issue) => issue.message)).toEqual([
      "phone",
      "time",
    ]);
  });

  it("sends the phone with its country code and the chosen days and projects", () => {
    expect(
      reportScheduleToApi({
        name: "Directeur",
        phone: "22 41 18 30",
        time: "07:15",
        weekdays: ["5", "0"],
        language: "ar",
        enabled: false,
        projects: ["3", "5"],
      }),
    ).toEqual({
      name: "Directeur",
      phone: "+22222411830",
      send_time: "07:15",
      weekdays: [5, 0],
      language: "ar",
      is_enabled: false,
      projects: [3, 5],
    });
  });

  it("puts the backend's refusals under their fields", () => {
    expect(
      reportScheduleErrorsFromApi({ phone: "Numéro invalide", send_time: "Heure", other: "x" }),
    ).toEqual({ phone: "Numéro invalide", time: "Heure" });
  });
});
