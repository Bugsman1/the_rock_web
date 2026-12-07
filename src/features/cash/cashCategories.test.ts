import { describe, expect, it } from "vitest";
import { categoryShown, transactionFromApi } from "@/lib/cashTransactions";
import { categoryFromApi, formCategories } from "./cash";
import {
  asCashCategory,
  createCustomCategorySchema,
  customCategoryErrorsFromApi,
  customCategoryFromApi,
  customCategoryToApi,
} from "./cashCategories";
import { apiCustomCategory, apiTransaction } from "./cashTesting";

describe("categoryFromApi", () => {
  it("reads a category with its label, type and whether it is automatic or added by users", () => {
    expect(
      categoryFromApi({
        id: null,
        value: "supplier_payment",
        label: "Paiement fournisseur",
        transaction_type: "expense",
        is_automatic: true,
        is_custom: false,
      }),
    ).toEqual({
      value: "supplier_payment",
      label: "Paiement fournisseur",
      type: "expense",
      automatic: true,
      custom: false,
    });
    expect(
      categoryFromApi({
        id: 4,
        value: "4",
        label: "Pneus",
        transaction_type: "expense",
        is_automatic: false,
        is_custom: true,
      }),
    ).toMatchObject({ value: "4", label: "Pneus", custom: true });
  });
});

describe("formCategories", () => {
  const categories = [
    { value: "wages", label: "Salaires", type: "expense", automatic: false, custom: false },
    { value: "other_expense", label: "Autres", type: "expense", automatic: false, custom: false },
    { value: "4", label: "Pneus", type: "expense", automatic: false, custom: true },
    { value: "fuel", label: "Carburant", type: "expense", automatic: false, custom: false },
    {
      value: "supplier_payment",
      label: "Fournisseur",
      type: "expense",
      automatic: true,
      custom: false,
    },
    { value: "grinding_income", label: "Broyage", type: "income", automatic: false, custom: false },
    { value: "5", label: "Location", type: "income", automatic: false, custom: true },
    {
      value: "settlement_return",
      label: "Règlement",
      type: "income",
      automatic: true,
      custom: false,
    },
  ] as const;

  it("offers the business's own expenses in their order, then those users added, another expense last", () => {
    expect(formCategories(categories, "expense").map((category) => category.value)).toEqual([
      "fuel",
      "4",
      "other_expense",
    ]);
  });

  it("offers every manual income category, those users added included", () => {
    expect(formCategories(categories, "income").map((category) => category.value)).toEqual([
      "grinding_income",
      "5",
    ]);
  });
});

describe("categoryShown", () => {
  const fuel = transactionFromApi({
    ...apiTransaction,
    transaction_type: "expense",
    category: "fuel",
    source: "manual",
  });

  it("shows the typed name of another expense, else the category's label", () => {
    expect(categoryShown(fuel)).toBe("Carburant");
    expect(categoryShown({ ...fuel, category: "other_expense", categoryName: "Pneus" })).toBe(
      "Pneus",
    );
  });
});

describe("customCategoryFromApi", () => {
  it("reads a category users added and offers it like any other category", () => {
    const tyres = customCategoryFromApi({ ...apiCustomCategory, transaction_type: "expense" });

    expect(tyres).toEqual({ id: "4", name: "Pneus", type: "expense" });
    expect(asCashCategory(tyres)).toEqual({
      value: "4",
      label: "Pneus",
      type: "expense",
      automatic: false,
      custom: true,
    });
  });
});

describe("createCustomCategorySchema", () => {
  const schema = createCustomCategorySchema({ required: "required" });

  it("requires a name of at most 100 characters", () => {
    expect(schema.safeParse({ name: " ", type: "expense" }).error?.issues[0]).toMatchObject({
      path: ["name"],
      message: "required",
    });
    expect(schema.safeParse({ name: "x".repeat(101), type: "expense" }).success).toBe(false);
    expect(schema.safeParse({ name: "Loyer", type: "income" }).success).toBe(true);
  });
});

describe("customCategoryToApi", () => {
  it("sends the trimmed name with its type", () => {
    expect(customCategoryToApi({ name: " Loyer ", type: "income" })).toEqual({
      name: "Loyer",
      transaction_type: "income",
    });
  });
});

describe("customCategoryErrorsFromApi", () => {
  it("puts the backend's errors on the name and the type", () => {
    expect(
      customCategoryErrorsFromApi({ name: "Existe déjà.", transaction_type: "Fixé." }),
    ).toEqual({ name: "Existe déjà.", type: "Fixé." });
  });
});
