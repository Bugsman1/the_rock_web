import { describe, expect, it } from "vitest";
import {
  dailyCashFilterFromState,
  dailyCashFilterState,
  dailyCashQueryFromParams,
  dailyCashQueryParams,
  isDailyCashFiltered,
} from "./dailyCashQuery";

describe("daily cash address", () => {
  it("keeps only valid filters, page and drawer", () => {
    const query = dailyCashQueryFromParams(
      new URLSearchParams(
        "q= pain &type=expense&status=paid&from=2026-12-01&to=bad&page=2&edit=21",
      ),
    );

    expect(query).toEqual({
      search: "pain",
      type: "expense",
      status: undefined,
      from: "2026-12-01",
      to: "",
      page: 2,
      drawer: { kind: "edit", id: "21" },
    });
    expect(dailyCashQueryParams(query).toString()).toBe(
      "q=pain&type=expense&from=2026-12-01&page=2&edit=21",
    );
  });

  it("opens the new spend drawer and ignores an id that is not a number", () => {
    expect(dailyCashQueryFromParams(new URLSearchParams("new=1")).drawer).toEqual({ kind: "new" });
    expect(dailyCashQueryFromParams(new URLSearchParams("delete=abc")).drawer).toBeUndefined();
  });

  it("turns the filter menu's choices into the filter and back", () => {
    const filter = {
      search: "pain",
      type: "income",
      status: "pending",
      from: "",
      to: "2026-12-05",
    } as const;
    const state = dailyCashFilterState(filter);

    expect(dailyCashFilterFromState("pain", state)).toEqual(filter);
    expect(isDailyCashFiltered(filter)).toBe(true);
    expect(
      isDailyCashFiltered({ search: "", type: undefined, status: undefined, from: "", to: "" }),
    ).toBe(false);
  });
});
