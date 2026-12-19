import { describe, expect, it } from "vitest";
import {
  coordinatesOf,
  createMineSchema,
  isMineField,
  mineErrorsFromApi,
  mineFromApi,
  mineStatementFromApi,
  mineToApi,
  mineTransactionToApi,
} from "./mines";
import { apiMine, apiStatement } from "./minesTesting";

describe("mineFromApi", () => {
  it("reads the mine with its coordinates and account totals", () => {
    expect(mineFromApi(apiMine)).toEqual({
      id: "3",
      name: "Mine de Tasiast",
      latitude: 20.5675,
      longitude: -15.54,
      income: 20000,
      expense: 12000,
      balance: 8000,
    });
  });
});

describe("coordinatesOf", () => {
  it("writes the latitude then the longitude, as GPS gives them", () => {
    expect(coordinatesOf({ latitude: 20.5675, longitude: -15.54 })).toBe("20.5675, -15.54");
  });
});

describe("mineStatementFromApi", () => {
  it("reads the balances and lets every line change", () => {
    const statement = mineStatementFromApi(apiStatement);

    expect(statement).toMatchObject({ openingBalance: 0, closingBalance: 8000 });
    expect(statement.lines.every((line) => line.editable)).toBe(true);
  });
});

describe("createMineSchema", () => {
  const schema = createMineSchema({
    required: "required",
    latitudeInvalid: "latitude",
    longitudeInvalid: "longitude",
  });

  it("accepts a named mine with coordinates on the globe", () => {
    expect(schema.safeParse({ name: " Tasiast ", latitude: -90, longitude: 180 }).data).toEqual({
      name: "Tasiast",
      latitude: -90,
      longitude: 180,
    });
  });

  it("requires a name and coordinates within their limits", () => {
    const issues = schema.safeParse({ name: " ", latitude: 90.5, longitude: Number.NaN }).error
      ?.issues;

    expect(issues?.map((issue) => issue.message)).toEqual(["required", "latitude", "longitude"]);
    expect(schema.safeParse({ name: "A", latitude: 0, longitude: -181 }).success).toBe(false);
  });
});

describe("mineToApi and mineErrorsFromApi", () => {
  it("sends the trimmed name and the coordinates with six decimals", () => {
    expect(mineToApi({ name: " Tasiast ", latitude: 20.5675, longitude: -15.54 })).toEqual({
      name: "Tasiast",
      latitude: "20.567500",
      longitude: "-15.540000",
    });
  });

  it("puts the backend's errors on our fields", () => {
    expect(
      mineErrorsFromApi({ name: "Existe déjà.", latitude: "Trop de chiffres.", x: "y" }),
    ).toEqual({ name: "Existe déjà.", latitude: "Trop de chiffres." });
    expect(isMineField("longitude")).toBe(true);
    expect(isMineField("balance")).toBe(false);
  });
});

describe("mineTransactionToApi", () => {
  it("sends the mine with the movement", () => {
    expect(
      mineTransactionToApi(
        "3",
        { category: "4", amount: 500, date: "2026-12-10", time: "09:00", description: "" },
        "2026-12-10T09:00:00Z",
      ),
    ).toEqual({
      mine: 3,
      category: 4,
      amount: "500",
      transaction_date: "2026-12-10T09:00:00Z",
      description: "",
    });
  });
});
