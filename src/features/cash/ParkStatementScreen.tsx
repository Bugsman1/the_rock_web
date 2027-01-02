import { useLoaderData, useLocation, useNavigation } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { SignedAmount } from "@/components/cash/SignedAmount";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DetailCard } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { FilterMenu } from "@/components/ui/FilterMenu";
import {
  PageSkeleton,
  SkeletonDetails,
  SkeletonHeader,
  SkeletonTable,
} from "@/components/ui/LoadingDots";
import { PageLayout } from "@/components/ui/PageHeader";
import { PdfButton } from "@/components/ui/PdfPreview";
import { TablePanel } from "@/components/ui/TablePanel";
import { useReplace } from "@/i18n/navigation";
import { notFound } from "@/lib/api/client";
import { formatDateTime, formatMoney } from "@/lib/format";
import { parks } from "@/lib/parks";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { PARK_CASH_HREF, parkStatementHref } from "@/lib/routes";
import { getParkStatement, getParkStatementPdf } from "./cashApi";
import { parkStatementParams, parkStatementQueryFromParams } from "./parkStatement";
import type { ParkStatement, ParkStatementLine } from "./parkStatement";

export async function parkStatementLoader({ params, request }: LoaderFunctionArgs) {
  const projects = await getProjects();
  const project = findProject(projects, params.project ?? "") ?? notFound();

  if (project.hasUnloadingParks !== true) {
    notFound();
  }

  const query = parkStatementQueryFromParams(new URL(request.url).searchParams);

  return {
    project,
    hasOtherProjects:
      projects.filter((other) => isInService(other) && other.hasUnloadingParks === true).length > 1,
    query,
    statement: await getParkStatement(project.id, query),
  };
}

function StatementTable({ statement }: { statement: ParkStatement }) {
  const t = useTranslations("cash.parkStatement");
  const locale = useLocale();
  const text = (value: string) => (value === "" ? "—" : <span dir="auto">{value}</span>);
  const columns: DataColumn<ParkStatementLine>[] = [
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
      cell: (line) => text(line.categoryName),
    },
    {
      key: "description",
      header: t("columns.description"),
      className: "text-ink-muted font-semibold",
      cell: (line) => text(line.description),
    },
    {
      key: "customer",
      header: t("columns.customer"),
      className: "text-ink font-semibold",
      cell: (line) => text(line.customerName),
    },
    {
      key: "amount",
      header: t("columns.amount"),
      align: "end",
      className: "font-bold",
      cell: (line) => <SignedAmount transaction={line} />,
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

export function ParkStatementScreen() {
  const { project, hasOtherProjects, query, statement } =
    useLoaderData<typeof parkStatementLoader>();
  const t = useTranslations("cash.parkStatement");
  const parkNames = useTranslations("parks");
  const common = useTranslations("common");
  const locale = useLocale();
  const replace = useReplace();
  const navigation = useNavigation();
  const { pathname } = useLocation();
  // Another park or period of this page: only its figures are on the way.
  const reloading = navigation.state === "loading" && navigation.location.pathname === pathname;
  const money = (amount: number) => formatMoney(amount, locale);
  const hrefFor = (next: typeof query) => parkStatementHref(project.id, parkStatementParams(next));

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: PARK_CASH_HREF } : {})}
      backLabel={common("back")}
      title={t("title", { park: parkNames(query.park) })}
      description={common("projectTitle", { name: project.name })}
      action={
        <div className="flex flex-wrap items-center gap-3">
          {parks.map((park) => (
            <ButtonLink
              key={park}
              samePage
              href={hrefFor({ ...query, park })}
              variant={park === query.park ? "primary" : "secondary"}
            >
              {parkNames(park)}
            </ButtonLink>
          ))}
          <FilterMenu
            groups={[]}
            dateLabel={t("period")}
            state={{ selection: {}, client: "", from: query.from, to: query.to }}
            onApply={(state) => replace(hrefFor({ ...query, from: state.from, to: state.to }))}
          />
        </div>
      }
    >
      {reloading ? (
        <PageSkeleton label={common("loading")}>
          <StatementSkeleton />
        </PageSkeleton>
      ) : (
        <>
          <DetailCard items={[{ label: t("balance"), value: money(statement.balance) }]} />
          <TablePanel
            title={t("list")}
            action={
              <PdfButton
                key={`${query.park}-${query.from}-${query.to}`}
                load={(language) =>
                  getParkStatementPdf(
                    project.id,
                    query,
                    language,
                    t("pdfFileName", { park: query.park, language }),
                  )
                }
                label={t("print")}
                ariaLabel={t("printLabel")}
                failedMessage={t("printFailed")}
              />
            }
          >
            <StatementTable statement={statement} />
          </TablePanel>
        </>
      )}
    </PageLayout>
  );
}

function StatementSkeleton() {
  return (
    <>
      <SkeletonDetails count={1} />
      <SkeletonTable columns={5} />
    </>
  );
}

export function ParkStatementSkeleton() {
  return (
    <>
      <SkeletonHeader back description />
      <StatementSkeleton />
    </>
  );
}
