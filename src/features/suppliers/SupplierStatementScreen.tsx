import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { PeriodFilter, StatementPdf } from "@/components/account/AccountStatement";
import { useResourceName } from "@/components/resources/useResourceName";
import { DetailCard } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import { SkeletonDetails, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { PageLayout } from "@/components/ui/PageHeader";
import { TablePanel } from "@/components/ui/TablePanel";
import type { Locale } from "@/i18n/locales";
import { statementRangeFromParams } from "@/lib/accountStatement";
import { notFound } from "@/lib/api/client";
import { formatMoney, formatQuantity } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import { supplierHref, supplierStatementHref } from "@/lib/routes";
import { SupplierAccountTable } from "./SupplierAccountTable";
import type { StatementResource } from "./supplierStatement";
import { getSupplierStatement, getSupplierStatementPdf } from "./supplierStatementApi";
import { balanceStatusOf } from "./suppliers";
import { getSupplier } from "./suppliersApi";

export async function supplierStatementLoader({ params, request }: LoaderFunctionArgs) {
  const id = params.supplier ?? "";

  if (!isRecordId(id)) {
    notFound();
  }

  const range = statementRangeFromParams(new URL(request.url).searchParams);
  const [supplier, statement] = await Promise.all([
    getSupplier(id),
    getSupplierStatement(id, range),
  ]);

  return { supplier: supplier ?? notFound(), statement: statement ?? notFound(), range };
}

function ResourcesTable({ resources }: { resources: readonly StatementResource[] }) {
  const t = useTranslations("suppliers.statement.resources");
  const locale = useLocale();
  const resourceName = useResourceName();

  return (
    <TablePanel title={t("title")}>
      <DataTable
        columns={[
          {
            key: "resource",
            header: t("resource"),
            className: "text-ink font-semibold",
            cell: (row: StatementResource) => resourceName(row.resource),
          },
          {
            key: "project",
            header: t("project"),
            className: "text-ink-muted font-semibold",
            cell: (row: StatementResource) => <span dir="auto">{row.projectName}</span>,
          },
          {
            key: "quantity",
            header: t("quantity"),
            align: "end",
            className: "text-ink font-semibold",
            cell: (row: StatementResource) => formatQuantity(row.quantity, locale),
          },
          {
            key: "amount",
            header: t("amount"),
            align: "end",
            className: "text-ink font-bold",
            cell: (row: StatementResource) => formatMoney(row.amount, locale),
          },
        ]}
        rows={resources}
        rowKey={(row) => row.key}
        empty={t("empty")}
      />
    </TablePanel>
  );
}

export function SupplierStatementScreen() {
  const { supplier, statement, range } = useLoaderData<typeof supplierStatementLoader>();
  const t = useTranslations("suppliers");
  const common = useTranslations("common");
  const totals = useTranslations("account.statement");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const hrefOf = (params: URLSearchParams) => supplierStatementHref(supplier.id, params);
  const loadPdf = (language: Locale) =>
    getSupplierStatementPdf(
      supplier.id,
      range,
      language,
      t("statement.pdfFileName", { id: supplier.id, language }),
    );

  return (
    <PageLayout
      backHref={supplierHref(supplier.id)}
      backLabel={common("back")}
      title={t("statement.title", { name: supplier.name })}
      action={<StatementPdf load={loadPdf} />}
    >
      <DetailCard
        items={[
          { label: totals("opening"), value: money(statement.openingBalance) },
          { label: t("fields.paid"), value: money(statement.paid) },
          { label: t("fields.delivered"), value: money(statement.delivered) },
          { label: totals("closing"), value: money(statement.closingBalance) },
          {
            label: t("fields.status"),
            value: t(`status.${balanceStatusOf(statement.closingBalance)}`),
          },
        ]}
      />

      <ResourcesTable resources={statement.resources} />

      <SupplierAccountTable
        entries={statement.entries}
        filter={<PeriodFilter range={range} hrefOf={hrefOf} />}
      />
    </PageLayout>
  );
}

export function SupplierStatementSkeleton() {
  return (
    <>
      <SkeletonHeader back />
      <SkeletonDetails count={5} />
      <SkeletonTable columns={4} rows={2} />
      <SkeletonTable columns={7} />
    </>
  );
}
