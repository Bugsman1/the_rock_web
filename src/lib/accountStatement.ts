import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "@/lib/api/client";
import type { TransactionType } from "@/lib/cashTransactions";
import { isIsoDate, requiredIsoDate, requiredTime } from "@/lib/datetime";
import { fromDecimal, toMoneyDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import { isRecordId } from "@/lib/projects";

const DESCRIPTION_MAX_LENGTH = 255;

/** The project whose cash pays the new mine and vehicle expenses. */
export const EXPENSE_PROJECT_ID = "9";

export type AccountCategory = {
  id: string;
  name: string;
  type: TransactionType;
};

export type AccountLine = {
  id: string;
  at: IsoTimestamp;
  type: TransactionType;
  category: string;
  categoryName: string;
  description: string;
  amount: number;
  balance: number;
  editable: boolean;
  /** An expense's; undefined on incomes and on expenses recorded before they named one. */
  project?: { id: string; name: string };
};

export type AccountStatement = {
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  lines: readonly AccountLine[];
};

export type StatementRange = { from: string; to: string };

export type AccountDrawer =
  | { kind: "edit" | "delete" }
  | { kind: "add"; type: TransactionType }
  | { kind: "transaction" | "deleteTransaction"; line: AccountLine };

type ApiCategory = { id: number; name: string; transaction_type: TransactionType };

type ApiStatementLine = {
  id: number;
  transaction_date: string;
  transaction_type: TransactionType;
  category: number;
  category_name: string;
  description: string;
  amount: string;
  balance: string;
};

type ApiStatement<Line extends ApiStatementLine> = {
  opening_balance: string;
  total_income: string;
  total_expense: string;
  closing_balance: string;
  transactions: readonly Line[];
};

type ApiTransactionProject = { id: number; project?: number | null; project_name?: string | null };

/** The statement's lines carry no project: it comes from the account's transactions. */
export function withProjects(
  statement: AccountStatement,
  transactions: readonly ApiTransactionProject[],
): AccountStatement {
  const projects = new Map(
    transactions.flatMap(({ id, project, project_name }) =>
      project === null || project === undefined
        ? []
        : [[String(id), { id: String(project), name: project_name ?? "" }] as const],
    ),
  );

  return {
    ...statement,
    lines: statement.lines.map((line) => {
      const project = projects.get(line.id);

      return project === undefined ? line : { ...line, project };
    }),
  };
}

/** The project an expense is sent with. An older one without a project stays without one:
 * adding it would move the expense into that project's cash. */
export function expenseProject(
  type: TransactionType,
  line: AccountLine | undefined,
): string | undefined {
  if (type === "income") return undefined;

  return line === undefined ? EXPENSE_PROJECT_ID : line.project?.id;
}

export function accountCategoryFromApi(category: ApiCategory): AccountCategory {
  return { id: String(category.id), name: category.name, type: category.transaction_type };
}

export function accountStatementFromApi<Line extends ApiStatementLine>(
  statement: ApiStatement<Line>,
  isEditable: (line: Line) => boolean,
): AccountStatement {
  return {
    openingBalance: fromDecimal(statement.opening_balance),
    income: fromDecimal(statement.total_income),
    expense: fromDecimal(statement.total_expense),
    closingBalance: fromDecimal(statement.closing_balance),
    lines: statement.transactions.map((line) => ({
      id: String(line.id),
      at: line.transaction_date,
      type: line.transaction_type,
      category: String(line.category),
      categoryName: line.category_name,
      description: line.description,
      amount: fromDecimal(line.amount),
      balance: fromDecimal(line.balance),
      editable: isEditable(line),
    })),
  };
}

export function statementRangeFromParams(params: URLSearchParams): StatementRange {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const validFrom = isIsoDate(from) ? from : "";
  const validTo = isIsoDate(to) && (validFrom === "" || to >= validFrom) ? to : "";

  return { from: validFrom, to: validTo };
}

export function statementRangeParams({ from, to }: StatementRange): URLSearchParams {
  return new URLSearchParams({
    ...(from === "" ? {} : { from }),
    ...(to === "" ? {} : { to }),
  });
}

export function statementRangeToApi({ from, to }: StatementRange) {
  return { ...(from === "" ? {} : { date__gte: from }), ...(to === "" ? {} : { date__lte: to }) };
}

function lineOf(lines: readonly AccountLine[], id: string | null): AccountLine | undefined {
  return id === null ? undefined : lines.find((line) => line.id === id);
}

export function accountDrawerFromParams(
  params: URLSearchParams,
  lines: readonly AccountLine[],
): AccountDrawer | undefined {
  const add = params.get("add");
  const edited = lineOf(lines, params.get("transaction"));
  const removed = lineOf(lines, params.get("deleteTransaction"));

  if (params.get("edit") === "1") return { kind: "edit" };
  if (params.get("delete") === "1") return { kind: "delete" };
  if (add === "income" || add === "expense") return { kind: "add", type: add };
  if (edited !== undefined) return { kind: "transaction", line: edited };
  if (removed !== undefined) return { kind: "deleteTransaction", line: removed };

  return undefined;
}

export function accountDrawerParams(
  range: StatementRange,
  drawer: Record<string, string>,
): URLSearchParams {
  return new URLSearchParams({ ...Object.fromEntries(statementRangeParams(range)), ...drawer });
}

export function createAccountTransactionSchema(messages: {
  required: string;
  amountInvalid: string;
  dateInvalid: string;
  timeInvalid: string;
}) {
  return z.object({
    category: z.string().refine(isRecordId, messages.required),
    amount: z.number({ error: messages.amountInvalid }).positive(messages.amountInvalid),
    date: requiredIsoDate(messages),
    time: requiredTime(messages),
    description: z.string().trim().max(DESCRIPTION_MAX_LENGTH),
    project: z.string().optional(),
  });
}

export type AccountTransactionValues = z.infer<ReturnType<typeof createAccountTransactionSchema>>;

const transactionFields: readonly (keyof AccountTransactionValues)[] = [
  "category",
  "amount",
  "date",
  "time",
  "description",
];

export function isAccountTransactionField(value: string): value is keyof AccountTransactionValues {
  return transactionFields.some((field) => field === value);
}

export function accountTransactionToApi(
  { category, amount, description, project }: AccountTransactionValues,
  at: IsoTimestamp,
) {
  return {
    category: Number(category),
    amount: toMoneyDecimal(amount),
    transaction_date: at,
    description: description.trim(),
    ...(project === undefined ? {} : { project: Number(project) }),
  };
}

export function accountTransactionErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof AccountTransactionValues> {
  return {
    ...(errors.category === undefined ? {} : { category: errors.category }),
    ...(errors.amount === undefined ? {} : { amount: errors.amount }),
    ...(errors.transaction_date === undefined ? {} : { date: errors.transaction_date }),
    ...(errors.description === undefined ? {} : { description: errors.description }),
  };
}
