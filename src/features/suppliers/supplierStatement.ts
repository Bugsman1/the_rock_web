import type { ApiSchema } from "@/lib/api/client";
import { fromDecimal } from "@/lib/format";
import { kindNamed } from "@/lib/resourceKinds";
import { accountEntryFromApi } from "./supplierAccount";
import type { AccountEntry } from "./supplierAccount";
import type { SuppliedResource } from "./suppliers";

export type StatementResource = {
  key: string;
  resource: Pick<SuppliedResource, "kind" | "name">;
  projectName: string;
  quantity: number;
  amount: number;
};

export type SupplierStatement = {
  openingBalance: number;
  paid: number;
  delivered: number;
  closingBalance: number;
  resources: readonly StatementResource[];
  entries: readonly AccountEntry[];
};

export function supplierStatementFromApi(
  statement: ApiSchema<"SupplierStatement">,
): SupplierStatement {
  return {
    openingBalance: fromDecimal(statement.opening_balance),
    paid: fromDecimal(statement.total_paid),
    delivered: fromDecimal(statement.total_delivered),
    closingBalance: fromDecimal(statement.closing_balance),
    resources: statement.resources.map((row) => ({
      key: `${String(row.resource)}-${String(row.project)}`,
      resource: { kind: kindNamed(row.resource_name), name: row.resource_name },
      projectName: row.project_name,
      quantity: fromDecimal(row.quantity),
      amount: fromDecimal(row.amount),
    })),
    entries: statement.transactions.map((line) => ({
      ...accountEntryFromApi(line),
      projectId: line.project === null ? undefined : String(line.project),
    })),
  };
}
