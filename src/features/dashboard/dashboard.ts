import type { ApiSchema } from "@/lib/api/client";
import { isIsoDate } from "@/lib/datetime";
import { fromDecimal } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";

export type ProjectChoice = { id: ProjectId; name: string };

export type TodayFigures = {
  date: string;
  bags?: { arrived: number; ground: number; grinding: number; notGround: number };
  grinders?: { total: number; maintenance: number };
  refining?: {
    goldGrams: number;
    goldWithMercuryGrams: number;
    refinings: number;
    notWeighed: number;
  };
  mercury?: { spentGrams: number; remainingGrams: number | undefined };
  cash?: {
    income: number;
    expense: number;
    net: number;
    pendingIncome: number;
    pendingExpense: number;
    expensesByCategory: readonly { category: string; label: string; amount: number }[];
    ownerBalance: number;
    dailyBalance: number;
    refinersBalance: number;
    eastParkBalance: number;
    westParkBalance: number;
  };
};

export type AttentionItem =
  | { kind: "longGrindings"; count: number; hours: number }
  | { kind: "goldNotWeighed"; count: number }
  | { kind: "shipmentsToSettle"; count: number; customers: number }
  | {
      kind: "unapprovedCash";
      incomeCount: number;
      incomeAmount: number;
      expenseCount: number;
      expenseAmount: number;
    }
  | { kind: "unpaidTransport"; count: number; amount: number };

export function projectChoices(today: ApiSchema<"Today">): readonly ProjectChoice[] {
  return today.projects.map((project) => ({
    id: String(project.project),
    name: project.project_name,
  }));
}

export function chosenDay(wanted: string | null, today: string): string | undefined {
  return wanted !== null && isIsoDate(wanted) && wanted <= today ? wanted : undefined;
}

export function chosenProject(
  choices: readonly ProjectChoice[],
  wanted: string | null,
): ProjectChoice | undefined {
  return choices.find((choice) => choice.id === wanted) ?? choices[0];
}

export function todayFromApi(date: string, project: ApiSchema<"ProjectToday">): TodayFigures {
  const { bags, grinders, refining, mercury, cash } = project;

  return {
    date,
    ...(bags === undefined
      ? {}
      : {
          bags: {
            arrived: fromDecimal(bags.arrived),
            ground: fromDecimal(bags.ground),
            grinding: fromDecimal(bags.grinding),
            notGround: fromDecimal(bags.not_ground),
          },
        }),
    ...(grinders === undefined ? {} : { grinders: { ...grinders } }),
    ...(refining === undefined
      ? {}
      : {
          refining: {
            goldGrams: fromDecimal(refining.gold_grams),
            goldWithMercuryGrams: fromDecimal(refining.gold_with_mercury_grams),
            refinings: refining.refinings,
            notWeighed: refining.not_weighed,
          },
        }),
    ...(mercury === undefined
      ? {}
      : {
          mercury: {
            spentGrams: fromDecimal(mercury.spent_grams),
            remainingGrams:
              mercury.remaining_grams === null ? undefined : fromDecimal(mercury.remaining_grams),
          },
        }),
    ...(cash === undefined
      ? {}
      : {
          cash: {
            income: fromDecimal(cash.income),
            expense: fromDecimal(cash.expense),
            net: fromDecimal(cash.net),
            pendingIncome: fromDecimal(cash.pending_income),
            pendingExpense: fromDecimal(cash.pending_expense),
            expensesByCategory: cash.expenses_by_category.map((row) => ({
              category: row.category,
              label: row.label,
              amount: fromDecimal(row.amount),
            })),
            ownerBalance: fromDecimal(cash.owner_balance),
            dailyBalance: fromDecimal(cash.daily_balance),
            refinersBalance: fromDecimal(cash.refiners_balance),
            eastParkBalance: fromDecimal(cash.east_park_balance),
            westParkBalance: fromDecimal(cash.west_park_balance),
          },
        }),
  };
}

export function attentionFromApi(
  project: ApiSchema<"ProjectAttention">,
  hours: number,
): readonly AttentionItem[] {
  const items: AttentionItem[] = [];
  const {
    long_grindings,
    gold_not_weighed,
    shipments_to_settle,
    unapproved_cash,
    unpaid_transport,
  } = project;

  if (long_grindings !== undefined && long_grindings.count > 0) {
    items.push({ kind: "longGrindings", count: long_grindings.count, hours });
  }
  if (gold_not_weighed !== undefined && gold_not_weighed.count > 0) {
    items.push({ kind: "goldNotWeighed", count: gold_not_weighed.count });
  }
  if (shipments_to_settle !== undefined && shipments_to_settle.count > 0) {
    items.push({
      kind: "shipmentsToSettle",
      count: shipments_to_settle.count,
      customers: shipments_to_settle.customers,
    });
  }
  if (
    unapproved_cash !== undefined &&
    unapproved_cash.income_count + unapproved_cash.expense_count > 0
  ) {
    items.push({
      kind: "unapprovedCash",
      incomeCount: unapproved_cash.income_count,
      incomeAmount: fromDecimal(unapproved_cash.income_amount),
      expenseCount: unapproved_cash.expense_count,
      expenseAmount: fromDecimal(unapproved_cash.expense_amount),
    });
  }
  if (unpaid_transport !== undefined && unpaid_transport.count > 0) {
    items.push({
      kind: "unpaidTransport",
      count: unpaid_transport.count,
      amount: fromDecimal(unpaid_transport.amount),
    });
  }

  return items;
}

export function shareOfTotal(amount: number, amounts: readonly number[]): number {
  const total = amounts.reduce((sum, value) => sum + value, 0);

  return total > 0 ? Math.round((amount / total) * 100) : 0;
}
