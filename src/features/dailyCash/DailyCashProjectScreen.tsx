import { useCallback } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { useRouteDrawer } from "@/components/ui/Drawer";
import { FilterMenu } from "@/components/ui/FilterMenu";
import type { FilterMenuGroup } from "@/components/ui/FilterMenu";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { DelayedSearchField } from "@/components/ui/SearchField";
import { TablePanel } from "@/components/ui/TablePanel";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { cashStatuses } from "@/lib/cashTransactions";
import { notFound } from "@/lib/api/client";
import { formatCount } from "@/lib/format";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { DAILY_CASH_HREF, dailyCashProjectHref } from "@/lib/routes";
import { isSpendEditable } from "./dailyCash";
import { getDailyBalances, getDailyMovement, getDailyMovementPage } from "./dailyCashApi";
import { DailyCashDrawers } from "./DailyCashDrawers";
import {
  dailyCashFilterFromState,
  dailyCashFilterState,
  dailyCashQueryFromParams,
  dailyCashQueryParams,
  isDailyCashFiltered,
  movementTypes,
} from "./dailyCashQuery";
import type { DailyCashDrawer } from "./dailyCashQuery";
import { useDailyBalanceStats } from "./DailyCashScreen";
import { DailyCashTable } from "./DailyCashTable";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

function openedId(drawer: DailyCashDrawer | undefined): string | undefined {
  return drawer === undefined || drawer.kind === "new" ? undefined : drawer.id;
}

export async function dailyCashProjectLoader({ params, request }: LoaderFunctionArgs) {
  const projects = await getProjects();
  const project = findProject(projects, params.project ?? "") ?? notFound();
  const query = dailyCashQueryFromParams(new URL(request.url).searchParams);
  const opened = openedId(query.drawer);
  const [balances, movements, movement] = await Promise.all([
    getDailyBalances(project.id),
    getDailyMovementPage(project.id, query, query.page),
    opened === undefined ? undefined : getDailyMovement(opened),
  ]);

  return {
    project,
    hasOtherProjects: projects.filter(isInService).length > 1,
    query,
    balance: balances.find((balance) => balance.project === project.id),
    movements,
    spend:
      movement !== undefined && movement.project === project.id && isSpendEditable(movement)
        ? movement
        : undefined,
  };
}

function useFilterGroups(): FilterMenuGroup[] {
  const t = useTranslations("dailyCash");
  const cash = useTranslations("cash");

  return [
    {
      key: "type",
      label: t("fields.type"),
      single: true,
      options: movementTypes.map((type) => ({ value: type, label: t(`types.${type}`) })),
    },
    {
      key: "status",
      label: t("fields.status"),
      single: true,
      options: cashStatuses.map((status) => ({ value: status, label: cash(`statuses.${status}`) })),
    },
  ];
}

export function DailyCashProjectScreen() {
  const { project, hasOtherProjects, query, balance, movements, spend } =
    useLoaderData<typeof dailyCashProjectLoader>();
  const t = useTranslations("dailyCash");
  const common = useTranslations("common");
  const locale = useLocale();
  const replace = useReplace();
  const can = useCan();
  const balanceStats = useDailyBalanceStats();
  const groups = useFilterGroups();
  const { page, pageCount } = movements;
  const hrefOf = (changes: { page?: number; drawer?: DailyCashDrawer }) =>
    dailyCashProjectHref(
      project.id,
      dailyCashQueryParams({ ...query, page, drawer: undefined, ...changes }),
    );
  const { close } = useRouteDrawer(hrefOf({}));
  const searchHref = useCallback(
    (search: string) =>
      dailyCashProjectHref(
        project.id,
        dailyCashQueryParams({ ...query, search, page: 1, drawer: undefined }),
      ),
    [project.id, query],
  );

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: DAILY_CASH_HREF } : {})}
      backLabel={common("back")}
      title={common("projectTitle", { name: project.name })}
      stats={balanceStats(balance)}
      action={
        can("daily_cash", "add") ? (
          <ButtonLink href={hrefOf({ drawer: { kind: "new" } })} variant="danger">
            <Icon name="minus" />
            {t("recordSpend")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel
        title={t("list.title")}
        search={{
          field: (
            <DelayedSearchField
              id="daily-cash-search"
              label={common("search")}
              placeholder={t("list.searchPlaceholder")}
              query={query.search}
              hrefFor={searchHref}
            />
          ),
        }}
        filter={
          <FilterMenu
            groups={groups}
            dateLabel={t("fields.date")}
            state={dailyCashFilterState(query)}
            onApply={(state) =>
              replace(
                dailyCashProjectHref(
                  project.id,
                  dailyCashQueryParams(dailyCashFilterFromState(query.search, state)),
                ),
              )
            }
          />
        }
      >
        <p className="text-ink-muted px-4 pt-3 text-sm font-semibold">
          {t("list.count", { count: formatCount(movements.total, locale) })}
        </p>

        <DailyCashTable
          movements={movements.items}
          filtered={isDailyCashFiltered(query)}
          hrefOf={(drawer) => hrefOf({ drawer })}
        />

        {pageCount > 1 ? (
          <Pagination
            summary={common("pageOf", {
              page: formatCount(page, locale),
              count: formatCount(pageCount, locale),
            })}
            previousLabel={common("previousPage")}
            nextLabel={common("nextPage")}
            previousHref={page > 1 ? hrefOf({ page: page - 1 }) : undefined}
            nextHref={page < pageCount ? hrefOf({ page: page + 1 }) : undefined}
          />
        ) : null}
      </TablePanel>

      <DailyCashDrawers
        project={project.id}
        available={balance?.available ?? 0}
        drawer={query.drawer}
        spend={spend}
        close={close}
      />
    </PageLayout>
  );
}

export function DailyCashProjectSkeleton() {
  return (
    <>
      <SkeletonHeader back stats={2}>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={5} search />
    </>
  );
}
