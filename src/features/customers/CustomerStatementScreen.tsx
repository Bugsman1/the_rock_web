import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { PeriodFilter, StatementPdf } from "@/components/account/AccountStatement";
import { DetailCard } from "@/components/ui/Cards";
import { SkeletonDetails, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { PageLayout } from "@/components/ui/PageHeader";
import type { Locale } from "@/i18n/locales";
import { statementRangeFromParams } from "@/lib/accountStatement";
import { notFound } from "@/lib/api/client";
import { getCustomer } from "@/lib/customersApi";
import { formatMoney } from "@/lib/format";
import { customerHref, customerStatementHref } from "@/lib/routes";
import { StatementLinesTable, StatementSettlementsTable } from "./CustomerStatementTables";
import { getCustomerStatement, getCustomerStatementPdf } from "./debtsApi";

export async function customerStatementLoader({ params, request }: LoaderFunctionArgs) {
  const customer = (await getCustomer(params.customer ?? "")) ?? notFound();
  const range = statementRangeFromParams(new URL(request.url).searchParams);

  return { customer, range, statement: await getCustomerStatement(customer.id, range) };
}

export function CustomerStatementScreen() {
  const { customer, range, statement } = useLoaderData<typeof customerStatementLoader>();
  const t = useTranslations("customers.statement");
  const totals = useTranslations("account.statement");
  const common = useTranslations("common");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const loadPdf = (language: Locale) =>
    getCustomerStatementPdf(
      customer.id,
      range,
      language,
      t("pdfFileName", { id: customer.id, language }),
    );

  return (
    <PageLayout
      backHref={customerHref(customer.id)}
      backLabel={common("back")}
      title={t("title", { name: customer.name })}
      action={<StatementPdf load={loadPdf} />}
    >
      <DetailCard
        items={[
          { label: totals("opening"), value: money(statement.openingBalance) },
          { label: t("debts"), value: money(statement.debts) },
          { label: t("paid"), value: money(statement.paid) },
          { label: totals("closing"), value: money(statement.closingBalance) },
          { label: t("status"), value: t(`statuses.${statement.status}`) },
        ]}
      />

      <StatementLinesTable
        lines={statement.lines}
        filter={
          <PeriodFilter
            range={range}
            hrefOf={(params) => customerStatementHref(customer.id, params)}
          />
        }
      />

      <StatementSettlementsTable
        settlements={statement.settlements}
        totalDue={statement.settlementsDue}
      />
    </PageLayout>
  );
}

export function CustomerStatementSkeleton() {
  return (
    <>
      <SkeletonHeader back />
      <SkeletonDetails count={5} />
      <SkeletonTable columns={7} />
      <SkeletonTable columns={11} rows={3} />
    </>
  );
}
