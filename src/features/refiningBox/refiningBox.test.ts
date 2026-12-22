import { describe, expect, it } from "vitest";
import {
  boxQueryFromParams,
  boxQueryParams,
  createFundSchema,
  fundErrorsFromApi,
  fundToApi,
  projectBoxesOf,
} from "./refiningBox";

const project = (id: string, name: string) => ({
  id,
  name,
  status: "active" as const,
  capital: 0,
  phones: [],
});

describe("refining box", () => {
  it("gives each project its box, 0 g when it was never funded", () => {
    expect(
      projectBoxesOf(
        [project("3", "Zouérat 1"), project("4", "Sfariyat 1")],
        [
          {
            id: 9,
            project: 3,
            project_name: "Zouérat 1",
            resource: 2,
            resource_name: "Mercure",
            quantity: "450.500",
            updated_at: "2026-12-22T08:00:00Z",
          },
        ],
      ),
    ).toEqual([
      { project: "3", projectName: "Zouérat 1", quantity: 450.5 },
      { project: "4", projectName: "Sfariyat 1", quantity: 0 },
    ]);
  });

  it("keeps its page and the fund drawer in the address", () => {
    const query = boxQueryFromParams(new URLSearchParams("page=2&fund=1"));

    expect(query).toEqual({ page: 2, funding: true });
    expect(boxQueryParams(query).toString()).toBe("page=2&fund=1");
    expect(boxQueryFromParams(new URLSearchParams("page=x"))).toEqual({ page: 1, funding: false });
  });

  it("funds a quantity above 0 and reads the backend's refusals", () => {
    const schema = createFundSchema({ quantityInvalid: "quantity" });

    expect(schema.safeParse({ quantity: 0, note: "" }).error?.issues[0]?.message).toBe("quantity");
    expect(schema.safeParse({ quantity: 12.5, note: " Semaine " }).data?.note).toBe("Semaine");
    expect(fundToApi("3", { quantity: 12.5, note: "Semaine" })).toEqual({
      project: 3,
      quantity: "12.500",
      note: "Semaine",
    });
    expect(fundErrorsFromApi({ project: "Pas de mercure en stock." })).toEqual({
      quantity: "Pas de mercure en stock.",
    });
  });
});
