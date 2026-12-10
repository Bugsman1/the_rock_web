import { describe, expect, it } from "vitest";
import {
  attentionFromApi,
  chosenDay,
  chosenProject,
  projectChoices,
  shareOfTotal,
  todayFromApi,
} from "./dashboard";
import { apiProjectAttention, apiProjectToday, apiToday } from "./dashboardTesting";

describe("dashboard", () => {
  it("opens on the project asked for, or the first one", () => {
    const choices = projectChoices(apiToday);

    expect(choices).toEqual([
      { id: "3", name: "Zouérat 1" },
      { id: "4", name: "Sfariyat 1" },
    ]);
    expect(chosenProject(choices, "4")?.id).toBe("4");
    expect(chosenProject(choices, "99")?.id).toBe("3");
    expect(chosenProject(choices, null)?.id).toBe("3");
    expect(chosenProject([], null)).toBeUndefined();
  });

  it("shows a day asked for up to today, else today", () => {
    expect(chosenDay("2026-12-04", "2026-12-08")).toBe("2026-12-04");
    expect(chosenDay("2026-12-08", "2026-12-08")).toBe("2026-12-08");
    expect(chosenDay("2026-12-09", "2026-12-08")).toBeUndefined();
    expect(chosenDay("2026-02-30", "2026-12-08")).toBeUndefined();
    expect(chosenDay(null, "2026-12-08")).toBeUndefined();
  });

  it("reads today's figures and keeps out the sections the role cannot see", () => {
    const figures = todayFromApi("2026-12-05", apiProjectToday);

    expect(figures.bags).toEqual({ arrived: 120, ground: 80, grinding: 40, notGround: 300 });
    expect(figures.mercury).toEqual({ spentGrams: 25, remainingGrams: undefined });
    expect(figures.cash?.expensesByCategory).toEqual([
      { category: "fuel", label: "Carburant", amount: 12000 },
    ]);
    expect(todayFromApi("2026-12-05", { project: 4, project_name: "Sfariyat 1" })).toEqual({
      date: "2026-12-05",
    });
  });

  it("lists only what is waiting on someone", () => {
    expect(attentionFromApi(apiProjectAttention, 8)).toEqual([
      { kind: "longGrindings", count: 2, hours: 8 },
      { kind: "shipmentsToSettle", count: 5, customers: 3 },
      {
        kind: "unapprovedCash",
        incomeCount: 1,
        incomeAmount: 4000,
        expenseCount: 2,
        expenseAmount: 3000,
      },
    ]);
    expect(attentionFromApi({ project: 3, project_name: "Zouérat 1" }, 8)).toEqual([]);
  });

  it("gives each expense its share of the day's expenses, in whole percents", () => {
    expect(shareOfTotal(3000, [3000, 9000])).toBe(25);
    expect(shareOfTotal(9000, [3000, 9000])).toBe(75);
    expect(shareOfTotal(1, [1, 2])).toBe(33);
    expect(shareOfTotal(0, [0, 0])).toBe(0);
    expect(shareOfTotal(0, [])).toBe(0);
  });
});
