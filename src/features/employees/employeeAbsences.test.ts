import { describe, expect, it } from "vitest";
import {
  absenceErrorsFromApi,
  absenceFromApi,
  absenceToApi,
  createAbsenceSchema,
  createResumeSchema,
  isAbsenceField,
  resumeErrorsFromApi,
  resumeToApi,
  suspensionOf,
} from "./employeeAbsences";
import { apiAbsence } from "./employeesTesting";

const schema = createAbsenceSchema({
  required: "required",
  dateInvalid: "date",
  endBeforeStart: "endBeforeStart",
});

function issues(result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return (result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]);
}

describe("absence form", () => {
  it("takes a start date alone, an end date on or after it, and trims the reason", () => {
    expect(schema.parse({ from: "2026-10-05", to: "", reason: " Malade " })).toEqual({
      from: "2026-10-05",
      to: "",
      reason: "Malade",
    });
    expect(schema.safeParse({ from: "2026-10-05", to: "2026-10-05", reason: "" }).success).toBe(
      true,
    );
  });

  it("needs a real start date and refuses an end before it", () => {
    expect(issues(schema.safeParse({ from: "", to: "2026-13-01", reason: "" }))).toEqual([
      ["from", "required"],
      ["to", "date"],
    ]);
    expect(issues(schema.safeParse({ from: "2026-10-05", to: "2026-10-04", reason: "" }))).toEqual([
      ["to", "endBeforeStart"],
    ]);
  });

  it("knows its fields", () => {
    expect(isAbsenceField("to")).toBe(true);
    expect(isAbsenceField("days")).toBe(false);
  });
});

describe("absences from and to the backend", () => {
  it("reads the days the backend counted", () => {
    expect(absenceFromApi(apiAbsence(4))).toEqual({
      id: "4",
      from: "2026-10-05",
      to: "2026-10-07",
      days: 3,
      reason: "Malade",
      byName: "admin",
    });
  });

  it("sends one day when no end date is typed", () => {
    expect(absenceToApi({ from: "2026-10-05", to: "", reason: "" }, false)).toEqual({
      start_date: "2026-10-05",
      end_date: "2026-10-05",
      reason: "",
    });
    expect(
      absenceToApi({ from: "2026-10-05", to: "2026-10-09", reason: "Congé" }, false),
    ).toMatchObject({ end_date: "2026-10-09" });
  });

  it("sends no end date for a suspension", () => {
    expect(absenceToApi({ from: "2026-10-05", to: "", reason: "Congé" }, true)).toEqual({
      start_date: "2026-10-05",
      end_date: null,
      reason: "Congé",
    });
  });

  it("reads a suspension as an absence with no end date", () => {
    const suspension = absenceFromApi(apiAbsence(5, { end_date: null }));
    expect(suspension.to).toBeUndefined();
    expect(suspensionOf([absenceFromApi(apiAbsence(4)), suspension])).toBe(suspension);
    expect(suspensionOf([absenceFromApi(apiAbsence(4))])).toBeUndefined();
  });

  it("puts the backend's messages on the form's fields", () => {
    expect(
      absenceErrorsFromApi({ start_date: "Déjà absent", end_date: "Après la fin", employee: "x" }),
    ).toEqual({ from: "Déjà absent", to: "Après la fin" });
  });
});

describe("coming back from a suspension", () => {
  const suspension = absenceFromApi(apiAbsence(5, { end_date: null }));
  const resume = createResumeSchema(suspension, {
    required: "required",
    dateInvalid: "date",
    returnBeforeStart: "returnBeforeStart",
  });

  it("needs a return date after the suspension's first day", () => {
    expect(issues(resume.safeParse({ returnOn: "" }))).toEqual([["returnOn", "required"]]);
    expect(issues(resume.safeParse({ returnOn: "2026-10-05" }))).toEqual([
      ["returnOn", "returnBeforeStart"],
    ]);
    expect(resume.safeParse({ returnOn: "2026-10-06" }).success).toBe(true);
  });

  it("ends the suspension the day before the return", () => {
    expect(resumeToApi({ returnOn: "2026-11-01" })).toEqual({ end_date: "2026-10-31" });
  });

  it("puts the backend's message on the return date", () => {
    expect(resumeErrorsFromApi({ end_date: "Trop tôt" })).toEqual({ returnOn: "Trop tôt" });
    expect(resumeErrorsFromApi({ reason: "x" })).toEqual({});
  });
});
