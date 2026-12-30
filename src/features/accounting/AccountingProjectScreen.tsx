import { useCallback } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useTranslations } from "use-intl";
import { useRouteDrawer } from "@/components/ui/Drawer";
import { PageLayout } from "@/components/ui/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { notFound } from "@/lib/api/client";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import {
  accountingCategoryStatementHref,
  accountingHref,
  accountingProjectHref,
} from "@/lib/routes";
import {
  approvalSearchFromParams,
  drawerFromParams,
  drawerParams,
  isReturnEditable,
  periodFromParams,
  periodParams,
  projectParams,
} from "./accounting";
import type { AccountingDrawer } from "./accounting";
import {
  getPayables,
  getPendingPage,
  getPendingTransaction,
  getProfitAndLoss,
  getReceivables,
  getReturnsPage,
  getShipmentReturn,
  getSummary,
} from "./accountingApi";
import { ApprovalPanel, RejectDrawer } from "./AccountingApproval";
import { categoryStatementParams } from "./categoryStatement";
import { ReturnDrawer, ReturnsPanel } from "./AccountingReturns";
import { PeriodFilter } from "./AccountingScreens";
import { BalancesTables, ProfitLossTables, SummaryTable } from "./AccountingTables";
import {
  SkeletonBar,
  SkeletonHeader,
  SkeletonTable,
  SkeletonTabs,
} from "@/components/ui/LoadingDots";

export async function accountingProjectLoader({ params, request }: LoaderFunctionArgs) {
  const { signal } = request;
  const projects = await getProjects(signal);
  const project = findProject(projects, params.project ?? "") ?? notFound();
  const search = new URL(request.url).searchParams;
  const period = periodFromParams(search, new Date());
  const approvalSearch = approvalSearchFromParams(search);
  const drawer = drawerFromParams(search);
  const [
    summary,
    profitLoss,
    pending,
    returns,
    waitingReturns,
    costsNotReturned,
    receivables,
    payables,
    rejecting,
    opened,
  ] = await Promise.all([
    getSummary(project.id, period, signal),
    getProfitAndLoss(project.id, period, signal),
    getPendingPage(project.id, approvalSearch, 1, signal),
    getReturnsPage(project.id, 1, "all", signal),
    getReturnsPage(project.id, 1, "waiting", signal),
    getReturnsPage(project.id, 1, "costsNotReturned", signal),
    getReceivables(project.id, signal),
    getPayables(project.id, signal),
    drawer?.kind === "reject" ? getPendingTransaction(project.id, drawer.id, signal) : undefined,
    drawer?.kind === "return"
      ? getShipmentReturn(project.id, drawer.settlement, drawer.shipment, signal)
      : undefined,
  ]);
  const returning = opened !== undefined && isReturnEditable(opened) ? opened : undefined;

  return {
    project,
    hasOtherProjects: projects.filter(isInService).length > 1,
    period,
    approvalSearch,
    summary,
    profitLoss,
    pending,
    returnsFirstPages: { all: returns, waiting: waitingReturns, costsNotReturned },
    receivables,
    payables,
    rejecting,
    returning,
  };
}

export function AccountingProjectScreen() {
  const {
    project,
    hasOtherProjects,
    period,
    approvalSearch,
    summary,
    profitLoss,
    pending,
    returnsFirstPages,
    receivables,
    payables,
    rejecting,
    returning,
  } = useLoaderData<typeof accountingProjectLoader>();
  const t = useTranslations("accounting");
  const common = useTranslations("common");
  const pageHref = accountingProjectHref(project.id, projectParams(period, approvalSearch));
  const { close } = useRouteDrawer(pageHref);
  const searchHref = useCallback(
    (next: string) => accountingProjectHref(project.id, projectParams(period, next.trim())),
    [project.id, period],
  );
  const hrefOf = (drawer: AccountingDrawer) =>
    accountingProjectHref(project.id, drawerParams(period, approvalSearch, drawer));

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: accountingHref(periodParams(period)) } : {})}
      backLabel={common("back")}
      title={common("projectTitle", { name: project.name })}
      description={t("approvedOnly")}
      action={
        <PeriodFilter
          period={period}
          hrefFor={(next) => accountingProjectHref(project.id, projectParams(next, approvalSearch))}
        />
      }
    >
      <SummaryTable summary={summary} />
      <Tabs
        label={t("tabs.label")}
        items={[
          {
            id: "approval",
            label: t("approval.title"),
            content: (
              <ApprovalPanel
                project={project.id}
                first={pending}
                search={approvalSearch}
                searchHref={searchHref}
                hrefOf={hrefOf}
              />
            ),
          },
          {
            id: "profitLoss",
            label: t("tabs.profitLoss"),
            content: (
              <ProfitLossTables
                report={profitLoss}
                statementHref={(category) =>
                  accountingCategoryStatementHref(
                    project.id,
                    categoryStatementParams(category, period),
                  )
                }
              />
            ),
          },
          {
            id: "returns",
            label: t("returns"),
            content: (
              <ReturnsPanel project={project.id} firstPages={returnsFirstPages} hrefOf={hrefOf} />
            ),
          },
          {
            id: "balances",
            label: t("tabs.balances"),
            content: <BalancesTables receivables={receivables} payables={payables} />,
          },
        ]}
      />

      <RejectDrawer key={rejecting?.id ?? "none"} transaction={rejecting} onClose={close} />
      <ReturnDrawer entry={returning} onClose={close} />
    </PageLayout>
  );
}

export function AccountingProjectSkeleton() {
  return (
    <>
      <SkeletonHeader back description>
        <SkeletonBar className="h-12 w-64" />
      </SkeletonHeader>
      <SkeletonTable rows={3} columns={4} />
      <SkeletonTabs count={2} />
      <SkeletonTable columns={5} />
    </>
  );
}
