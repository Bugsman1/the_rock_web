import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { PageLayout } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { notFound } from "@/lib/api/client";
import { formatCount, formatQuantity } from "@/lib/format";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { REFINING_BOX_HREF, refiningBoxProjectHref } from "@/lib/routes";
import { BoxHistoryTable } from "./BoxHistoryTable";
import { FundBoxForm } from "./FundBoxForm";
import { boxQueryFromParams, boxQueryParams, projectBoxesOf } from "./refiningBox";
import type { BoxQuery } from "./refiningBox";
import { getBoxMovementPage, getRefiningBoxes } from "./refiningBoxApi";

export async function refiningBoxProjectLoader({ params, request }: LoaderFunctionArgs) {
  const projects = await getProjects();
  const project = findProject(projects, params.project ?? "") ?? notFound();
  const query = boxQueryFromParams(new URL(request.url).searchParams);
  const [boxes, movements] = await Promise.all([
    getRefiningBoxes(project.id),
    getBoxMovementPage(project.id, query.page),
  ]);
  const [box] = projectBoxesOf([project], boxes);

  return {
    box: box ?? notFound(),
    hasOtherProjects: projects.filter(isInService).length > 1,
    query,
    movements,
  };
}

export function RefiningBoxProjectScreen() {
  const { box, hasOtherProjects, query, movements } =
    useLoaderData<typeof refiningBoxProjectLoader>();
  const t = useTranslations("refiningBox");
  const common = useTranslations("common");
  const locale = useLocale();
  const canFund = useCan()("inventory", "add");
  const { page, pageCount } = movements;
  const hrefOf = (changes: Partial<BoxQuery>) =>
    refiningBoxProjectHref(box.project, boxQueryParams({ ...query, funding: false, ...changes }));
  const { close } = useRouteDrawer(hrefOf({}));

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: REFINING_BOX_HREF } : {})}
      backLabel={common("back")}
      title={common("projectTitle", { name: box.projectName })}
      stats={[
        { label: t("inBox"), value: t("grams", { grams: formatQuantity(box.quantity, locale) }) },
      ]}
      action={
        canFund ? (
          <ButtonLink href={hrefOf({ funding: true })} variant="primary">
            <Icon name="plus" />
            {t("fund.button")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel title={t("history.title")}>
        <BoxHistoryTable movements={movements.items} />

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

      <Drawer
        open={query.funding && canFund}
        title={t("fund.title", { name: box.projectName })}
        closeLabel={common("close")}
        onClose={close}
      >
        {query.funding && canFund ? (
          <FundBoxForm box={box} onSaved={close} onCancel={close} />
        ) : null}
      </Drawer>
    </PageLayout>
  );
}

export function RefiningBoxProjectSkeleton() {
  return (
    <>
      <SkeletonHeader back stats={1}>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={6} />
    </>
  );
}
