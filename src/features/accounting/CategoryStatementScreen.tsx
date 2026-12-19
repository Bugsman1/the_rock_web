import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ActionButton } from "@/components/ui/ActionLink";
import { DetailCard } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { SkeletonDetails, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { PageLayout } from "@/components/ui/PageHeader";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import { TablePanel } from "@/components/ui/TablePanel";
import { isLocale } from "@/i18n/locales";
import { notFound } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney } from "@/lib/format";
import { findProject } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { accountingCategoryStatementHref, accountingProjectHref } from "@/lib/routes";
import { periodFromParams, periodParams } from "./accounting";
import type { Period } from "./accounting";
import { getCategoryStatement, getCategoryStatementPdf } from "./accountingApi";
import { PeriodFilter } from "./AccountingScreens";
import { categoryFromParams, categoryStatementParams } from "./categoryStatement";
import type { CategoryStatement, CategoryStatementLine } from "./categoryStatement";

export async function categoryStatementLoader({ params, request }: LoaderFunctionArgs) {
  const { signal } = request;
  const search = new URL(request.url).searchParams;
  const category = categoryFromParams(search) ?? notFound();
  const project = findProject(await getProjects(signal), params.project ?? "") ?? notFound();
  const period = periodFromParams(search, new Date());
  const statement =
    (await getCategoryStatement(project.id, category, period, signal)) ?? notFound();

  return { project, category, period, statement };
}

type StatementPdfProps = { project: string; category: string; period: Period; label: string };

function StatementPdf({ project, category, period, label }: StatementPdfProps) {
  const t = useTranslations("accounting.categoryStatement");
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview((language) =>
    getCategoryStatementPdf(
      project,
      category,
      period,
      language,
      t("pdfFileName", { category: label, language }),
    ),
  );

  return (
    <>
      <ActionButton
        icon="file-type-pdf"
        variant="ghost"
        busy={loading}
        ariaLabel={t("pdfLabel")}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {t("pdf")}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-danger-700 self-center text-[12px] font-semibold">
          {t("pdfFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </>
  );
}

function StatementTable({ statement }: { statement: CategoryStatement }) {
  const t = useTranslations("accounting.categoryStatement");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const amountOf = (line: CategoryStatementLine, type: CategoryStatementLine["type"]) =>
    line.type === type ? money(line.amount) : "—";
  const optional = (value: string) => (value === "" ? "—" : <span dir="auto">{value}</span>);
  const columns: DataColumn<CategoryStatementLine>[] = [
    {
      key: "date",
      header: t("columns.date"),
      className: "text-ink-muted font-semibold",
      cell: (line) => formatDateTime(line.at, locale),
    },
    {
      key: "category",
      header: t("columns.category"),
      className: "text-ink font-semibold",
      cell: (line) => <span dir="auto">{line.categoryName}</span>,
    },
    {
      key: "party",
      header: t("columns.party"),
      className: "text-ink font-semibold",
      cell: (line) => optional(line.partyName),
    },
    {
      key: "description",
      header: t("columns.description"),
      className: "text-ink-muted max-w-60 font-semibold",
      cell: (line) =>
        line.description === "" ? (
          "—"
        ) : (
          <span dir="auto" title={line.description} className="block truncate">
            {line.description}
          </span>
        ),
    },
    {
      key: "income",
      header: t("columns.income"),
      align: "end",
      className: "text-success-700 font-semibold",
      cell: (line) => amountOf(line, "income"),
    },
    {
      key: "expense",
      header: t("columns.expense"),
      align: "end",
      className: "text-danger-700 font-semibold",
      cell: (line) => amountOf(line, "expense"),
    },
    {
      key: "balance",
      header: t("columns.balance"),
      align: "end",
      className: "text-ink font-bold",
      cell: (line) => (
        <span className={cn(line.balance < 0 && "text-danger-700")}>{money(line.balance)}</span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={statement.lines}
      rowKey={(line) => line.id}
      empty={t("empty")}
    />
  );
}

export function CategoryStatementScreen() {
  const { project, category, period, statement } = useLoaderData<typeof categoryStatementLoader>();
  const t = useTranslations("accounting.categoryStatement");
  const common = useTranslations("common");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);

  return (
    <PageLayout
      backHref={accountingProjectHref(project.id, periodParams(period))}
      backLabel={common("back")}
      title={statement.label}
      description={common("projectTitle", { name: project.name })}
      action={
        <PeriodFilter
          period={period}
          hrefFor={(next) =>
            accountingCategoryStatementHref(project.id, categoryStatementParams(category, next))
          }
        />
      }
    >
      <DetailCard
        items={[
          { label: t("opening"), value: money(statement.openingBalance) },
          { label: t("income"), value: money(statement.income) },
          { label: t("expense"), value: money(statement.expense) },
          { label: t("closing"), value: money(statement.closingBalance) },
        ]}
      />
      <TablePanel
        title={t("title")}
        action={
          <StatementPdf
            project={project.id}
            category={category}
            period={period}
            label={statement.label}
          />
        }
      >
        <StatementTable statement={statement} />
      </TablePanel>
    </PageLayout>
  );
}

export function CategoryStatementSkeleton() {
  return (
    <>
      <SkeletonHeader back description />
      <SkeletonDetails count={4} />
      <SkeletonTable columns={7} />
    </>
  );
}
