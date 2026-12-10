import { describe, expect, it } from "vitest";
import { issuesOf, schemaMessages as messages } from "./inventoryTesting";
import {
  buysInitialQuantity,
  chargesInitialPrice,
  createResourceSchema,
  resourceErrorsFromApi,
  resourceFromApi,
  resourceToApi,
} from "./resources";
import type { ResourceChoice } from "./resources";

const noSupplier = { supplier: "", initialPrice: Number.NaN, paidFromCash: false };

const typed: ResourceChoice = "other";

const mercury: ResourceChoice = "mercury";

const other = { choice: typed, ...noSupplier };

describe("createResourceSchema", () => {
  it("accepts any name with its initial quantity", () => {
    expect(
      createResourceSchema(messages).safeParse({
        project: "3",
        name: "Chaux",
        initialQuantity: 0,
        ...other,
      }).success,
    ).toBe(true);
  });

  it("requires the name and the quantity, never negative", () => {
    const schema = createResourceSchema(messages);

    expect(
      issuesOf(
        schema.safeParse({ project: "3", name: "  ", initialQuantity: Number.NaN, ...other }),
      ),
    ).toEqual({ name: "required", initialQuantity: "required" });
    expect(
      issuesOf(schema.safeParse({ project: "3", name: "Eau", initialQuantity: -1, ...other })),
    ).toEqual({ initialQuantity: "invalid" });
  });

  it("asks the price of an initial quantity that comes from a supplier", () => {
    const schema = createResourceSchema(messages);
    const fuel = {
      project: "3",
      choice: typed,
      name: "Gasoil",
      initialQuantity: 100,
      supplier: "5",
      paidFromCash: false,
    };

    expect(issuesOf(schema.safeParse({ ...fuel, initialPrice: Number.NaN }))).toEqual({
      initialPrice: "price",
    });
    expect(issuesOf(schema.safeParse({ ...fuel, initialPrice: -1 }))).toEqual({
      initialPrice: "price",
    });
    expect(schema.safeParse({ ...fuel, initialPrice: 0 }).success).toBe(true);
    expect(
      schema.safeParse({ ...fuel, initialQuantity: 0, initialPrice: Number.NaN }).success,
    ).toBe(true);
  });

  it("takes an optional price for an initial quantity bought without a supplier", () => {
    const schema = createResourceSchema(messages);
    const lime = { project: "3", name: "Chaux", initialQuantity: 10, ...other };

    expect(schema.safeParse(lime).success).toBe(true);
    expect(schema.safeParse({ ...lime, initialPrice: 200 }).success).toBe(true);
    expect(issuesOf(schema.safeParse({ ...lime, initialPrice: -1 }))).toEqual({
      initialPrice: "price",
    });
  });

  it("takes the mercury from the list without a name, and refuses it typed", () => {
    const schema = createResourceSchema(messages);

    expect(
      schema.safeParse({
        project: "3",
        name: "",
        initialQuantity: 500,
        ...noSupplier,
        choice: mercury,
      }).success,
    ).toBe(true);
    for (const name of ["Mercure", " الزئبق ", "mercury"]) {
      expect(
        issuesOf(schema.safeParse({ project: "3", name, initialQuantity: 500, ...other })),
      ).toEqual({ name: "mercury from list" });
    }
    expect(
      schema.safeParse({ project: "3", name: "Eau", initialQuantity: 0, ...other }).success,
    ).toBe(true);
  });

  it("pays an initial quantity from the cash only at a price above zero", () => {
    const schema = createResourceSchema(messages);
    const lime = { project: "3", name: "Chaux", initialQuantity: 10, ...other };

    expect(issuesOf(schema.safeParse({ ...lime, paidFromCash: true }))).toEqual({
      initialPrice: "above zero",
    });
    expect(issuesOf(schema.safeParse({ ...lime, initialPrice: 0, paidFromCash: true }))).toEqual({
      initialPrice: "above zero",
    });
    expect(schema.safeParse({ ...lime, initialPrice: 200, paidFromCash: true }).success).toBe(true);
  });
});

describe("buysInitialQuantity", () => {
  it("buys only an initial quantity above zero with no supplier", () => {
    expect(buysInitialQuantity({ supplier: "", initialQuantity: 10 })).toBe(true);
    expect(buysInitialQuantity({ supplier: "", initialQuantity: 0 })).toBe(false);
    expect(buysInitialQuantity({ supplier: "5", initialQuantity: 10 })).toBe(false);
  });
});

describe("chargesInitialPrice", () => {
  it("charges only an initial quantity above zero given by a supplier", () => {
    expect(chargesInitialPrice({ supplier: "5", initialQuantity: 10 })).toBe(true);
    expect(chargesInitialPrice({ supplier: "5", initialQuantity: 0 })).toBe(false);
    expect(chargesInitialPrice({ supplier: "", initialQuantity: 10 })).toBe(false);
  });
});

describe("resourceToApi", () => {
  it("saves the mercury chosen as the refining material, any other under the name typed", () => {
    expect(
      resourceToApi({
        project: "3",
        name: "",
        initialQuantity: 10,
        ...noSupplier,
        choice: mercury,
      }),
    ).toEqual({
      project: 3,
      name: "Mercury",
      initial_quantity: "10.000",
      is_refining_material: true,
      is_stockable: true,
      initial_paid_from_cash: false,
    });
    expect(resourceToApi({ project: "3", name: "Chaux", initialQuantity: 2, ...other })).toEqual({
      project: 3,
      name: "Chaux",
      initial_quantity: "2.000",
      is_refining_material: false,
      is_stockable: true,
      initial_paid_from_cash: false,
    });
  });

  it("charges the initial quantity to its supplier at the price given", () => {
    expect(
      resourceToApi({
        project: "3",
        choice: typed,
        name: "Gasoil",
        initialQuantity: 100,
        supplier: "5",
        initialPrice: 300,
        paidFromCash: false,
      }),
    ).toMatchObject({
      initial_supplier: 5,
      initial_quantity: "100.000",
      initial_price: "300",
      initial_paid_from_cash: false,
    });
    expect(
      resourceToApi({
        project: "3",
        choice: typed,
        name: "Gasoil",
        initialQuantity: 0,
        supplier: "5",
        initialPrice: Number.NaN,
        paidFromCash: false,
      }),
    ).not.toHaveProperty("initial_supplier");
  });

  it("sends the price of an initial quantity bought without a supplier, paid from the cash", () => {
    const lime = { project: "3", name: "Chaux", initialQuantity: 10, ...other };

    expect(resourceToApi({ ...lime, initialPrice: 200, paidFromCash: true })).toMatchObject({
      initial_price: "200",
      initial_paid_from_cash: true,
    });
    expect(resourceToApi(lime)).not.toHaveProperty("initial_price");
  });
});

describe("resourceErrorsFromApi", () => {
  it("puts the backend's name errors on the name", () => {
    expect(resourceErrorsFromApi({ name: "Existe déjà.", initial_quantity: "Négative." })).toEqual({
      name: "Existe déjà.",
      initialQuantity: "Négative.",
    });
  });

  it("puts the backend's supplier and price errors on their fields", () => {
    expect(
      resourceErrorsFromApi({ initial_supplier: "Inactif.", initial_price: "Requis." }),
    ).toEqual({
      supplier: "Inactif.",
      initialPrice: "Requis.",
    });
  });
});

const stamps = { created_at: "2026-10-12T08:00:00Z", updated_at: "2026-10-12T08:00:00Z" };

describe("resourceFromApi", () => {
  const apiResource = {
    id: 2,
    project: 3,
    project_name: "Zouérat 1",
    name: "Water",
    initial_quantity: "10.000",
    current_quantity: "8.500",
    suppliers: [],
    is_stockable: true,
    ...stamps,
  };

  it("reads the type from the name and the quantities as numbers", () => {
    expect(resourceFromApi(apiResource)).toEqual({
      id: "2",
      project: "3",
      projectName: "Zouérat 1",
      kind: "water",
      name: "Water",
      initialQuantity: 10,
      currentQuantity: 8.5,
      isRefiningMaterial: false,
      isStockable: true,
      suppliers: [],
    });
  });

  it("reads its suppliers, skipping any entry without an id and a name", () => {
    expect(
      resourceFromApi({
        ...apiResource,
        suppliers: [{ id: 5, name: "Sidi Fournitures" }, { id: "6" }, { name: "Sans id" }],
      }).suppliers,
    ).toEqual([{ id: "5", name: "Sidi Fournitures" }]);
  });

  it("takes the refining material as the mercury", () => {
    expect(
      resourceFromApi({ ...apiResource, name: "Mercury", is_refining_material: true }),
    ).toMatchObject({ kind: "mercury", isRefiningMaterial: true });
  });

  it("keeps any other resource under its own name", () => {
    expect(resourceFromApi({ ...apiResource, name: "Chaux" })).toMatchObject({
      kind: undefined,
      name: "Chaux",
    });
  });
});
