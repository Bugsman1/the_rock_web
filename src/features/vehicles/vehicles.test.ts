import { describe, expect, it } from "vitest";
import {
  createVehicleSchema,
  isVehicleField,
  vehicleErrorsFromApi,
  vehicleFromApi,
  vehicleStatementFromApi,
  vehicleToApi,
  vehicleTransactionToApi,
} from "./vehicles";
import { apiStatement, apiVehicle } from "./vehiclesTesting";

describe("vehicleFromApi", () => {
  it("reads the vehicle with its account totals", () => {
    expect(vehicleFromApi(apiVehicle)).toEqual({
      id: "7",
      name: "Toyota Hilux",
      plate: "1234 AB 00",
      type: "hilux",
      openingBalance: 10000,
      income: 20000,
      expense: 12000,
      balance: 18000,
    });
  });
});

describe("vehicleStatementFromApi", () => {
  it("reads the backend's balances and lines as they are", () => {
    const statement = vehicleStatementFromApi(apiStatement);

    expect(statement).toMatchObject({
      openingBalance: 10000,
      income: 20000,
      expense: 12000,
      closingBalance: 18000,
    });
    expect(statement.lines[0]).toEqual({
      id: "20",
      at: "2026-12-05T08:00:00Z",
      type: "income",
      category: "3",
      categoryName: "Location",
      description: "",
      amount: 20000,
      balance: 30000,
      editable: true,
    });
  });

  it("never lets an income that comes from a shipment's payment change", () => {
    const [income] = vehicleStatementFromApi({
      ...apiStatement,
      transactions: apiStatement.transactions.map((line) => ({ ...line, shipment_payment: 12 })),
    }).lines;

    expect(income?.editable).toBe(false);
  });

  it("never lets the transport income of a shipment change", () => {
    const [income] = vehicleStatementFromApi({
      ...apiStatement,
      transactions: apiStatement.transactions.map((line) => ({ ...line, shipment: 7 })),
    }).lines;

    expect(income?.editable).toBe(false);
  });
});

describe("createVehicleSchema", () => {
  const schema = createVehicleSchema({ required: "required", amountInvalid: "amount" });

  it("accepts a named vehicle with a plate and an opening balance, even below 0", () => {
    expect(
      schema.safeParse({
        name: " Hilux ",
        plate: " 1234 AB 00 ",
        type: "truck",
        openingBalance: -500,
      }).data,
    ).toEqual({ name: "Hilux", plate: "1234 AB 00", type: "truck", openingBalance: -500 });
  });

  it("requires a name, a plate and a type, not an opening balance", () => {
    const issues = schema.safeParse({ name: " ", plate: "", type: "", openingBalance: Number.NaN })
      .error?.issues;

    expect(issues?.map((issue) => issue.message)).toEqual(["required", "required", "required"]);
  });
});

describe("vehicleToApi and vehicleErrorsFromApi", () => {
  it("sends the trimmed fields and the balance as typed", () => {
    expect(
      vehicleToApi({ name: " Hilux ", plate: " 1234 ", type: "truck", openingBalance: -500 }),
    ).toEqual({
      name: "Hilux",
      plate_number: "1234",
      vehicle_type: "truck",
      opening_balance: "-500",
    });
    expect(
      vehicleToApi({ name: "Hilux", plate: "1234", type: "hilux", openingBalance: Number.NaN }),
    ).toEqual({
      name: "Hilux",
      plate_number: "1234",
      vehicle_type: "hilux",
      opening_balance: "0",
    });
  });

  it("puts the backend's errors on our fields", () => {
    expect(vehicleErrorsFromApi({ plate_number: "Existe déjà.", other: "x" })).toEqual({
      plate: "Existe déjà.",
    });
    expect(isVehicleField("plate")).toBe(true);
    expect(isVehicleField("plate_number")).toBe(false);
  });
});

describe("vehicleTransactionToApi", () => {
  it("sends the vehicle, the category, the amount as typed and the moment", () => {
    expect(
      vehicleTransactionToApi(
        "7",
        { category: "4", amount: 5000, date: "2026-12-10", time: "09:00", description: " Plein " },
        "2026-12-10T09:00:00Z",
      ),
    ).toEqual({
      vehicle: 7,
      category: 4,
      amount: "5000",
      transaction_date: "2026-12-10T09:00:00Z",
      description: "Plein",
    });
  });
});
