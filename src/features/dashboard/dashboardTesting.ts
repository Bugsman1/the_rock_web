import type { ApiSchema } from "@/lib/api/client";

export const apiProjectToday: ApiSchema<"ProjectToday"> = {
  project: 3,
  project_name: "Zouérat 1",
  bags: { arrived: "120", ground: "80", grinding: "40", not_ground: "300" },
  grinders: { total: 20, maintenance: 2 },
  refining: { gold_grams: "152.5", gold_with_mercury_grams: "180", refinings: 3, not_weighed: 1 },
  mercury: { spent_grams: "25", remaining_grams: null },
  cash: {
    income: "50000.00",
    expense: "12000.00",
    net: "38000.00",
    pending_income: "0.00",
    pending_expense: "3000.00",
    expenses_by_category: [{ category: "fuel", label: "Carburant", amount: "12000.00" }],
    owner_balance: "900000.00",
    daily_balance: "14000.00",
    refiners_balance: "2000.00",
    east_park_balance: "0.00",
    west_park_balance: "0.00",
    balance: "916000.00",
  },
};

export const apiToday: ApiSchema<"Today"> = {
  date: "2026-12-05",
  projects: [
    apiProjectToday,
    { project: 4, project_name: "Sfariyat 1", grinders: { total: 8, maintenance: 0 } },
  ],
};

export const apiProjectAttention: ApiSchema<"ProjectAttention"> = {
  project: 3,
  project_name: "Zouérat 1",
  long_grindings: { count: 2, oldest_start_time: "2026-12-04T22:00:00Z" },
  gold_not_weighed: { count: 0, oldest_refining_date: null },
  shipments_to_settle: { count: 5, customers: 3 },
  unapproved_cash: {
    income_count: 1,
    income_amount: "4000.00",
    expense_count: 2,
    expense_amount: "3000.00",
  },
  unpaid_transport: { count: 0, amount: "0.00" },
};

export const apiAttention: ApiSchema<"Attention"> = {
  long_grinding_hours: 8,
  total: {},
  projects: [apiProjectAttention],
};
